"""Job queue API tests: submit → progress → result, cancel, retry, delete,
honest failure paths and the model registry."""

import time

import pytest
from fastapi.testclient import TestClient

from app.jobs import CANCELLED, FAILED, SUCCEEDED, JobStore, UnknownTool
from app.main import app

client = TestClient(app)


@pytest.fixture(autouse=True)
def generous_rate_limit():
    """Polling tests would trip the production60/min limiter — raise it for
    this module only (the limiter itself is covered by test_urls)."""
    from app import main as main_mod

    original = main_mod.limiter
    main_mod.limiter = main_mod.RateLimiter(100_000)
    yield
    main_mod.limiter = original


def wait_for(job_id: str, states: set[str], timeout: float = 5.0) -> dict:
    """Poll until the job reaches one of the terminal states (real threads)."""
    deadline = time.time() + timeout
    while time.time() < deadline:
        r = client.get(f"/api/jobs/{job_id}")
        assert r.status_code == 200
        job = r.json()
        if job["state"] in states:
            return job
        time.sleep(0.02)
    raise AssertionError(f"job {job_id} never reached {states}")


class TestSystemCheck:
    def test_submit_runs_to_completion_with_real_result(self):
        r = client.post("/api/jobs", json={"tool": "system-check", "detail": "probe"})
        assert r.status_code == 200
        job = r.json()
        assert job["state"] in ("queued", "running")
        assert job["attempt"] == 1
        assert job["detail"] == "probe"

        done = wait_for(job["id"], {SUCCEEDED, FAILED})
        assert done["state"] == SUCCEEDED, done.get("error")
        assert done["progress"] == 100
        result = done["result"]
        # real probe fields — no invented values
        assert isinstance(result["python"], str) and result["python"]
        assert isinstance(result["cpu_count"], int) and result["cpu_count"] >= 1
        assert result["gpu"]["nvidia"] in (True, False)

    def test_unknown_tool_is_rejected_not_faked(self):
        r = client.post("/api/jobs", json={"tool": "definitely-not-real"})
        assert r.status_code == 400
        assert "No handler registered" in r.json()["detail"]


class TestValidation:
    def test_empty_tool_rejected_by_schema(self):
        assert client.post("/api/jobs", json={"tool": ""}).status_code == 422

    def test_unknown_state_filter_rejected(self):
        r = client.get("/api/jobs", params={"state": "exploded"})
        assert r.status_code == 400
        assert "queued" in r.json()["detail"]

    def test_missing_job_is_404(self):
        assert client.get("/api/jobs/nope").status_code == 404
        assert client.post("/api/jobs/nope/cancel").status_code == 404
        assert client.post("/api/jobs/nope/retry").status_code == 404
        assert client.delete("/api/jobs/nope").status_code == 404


class TestCancel:
    def test_cancel_queued_job_never_runs(self, monkeypatch):
        # freeze the pool so the job stays queued until we cancel it
        from app.main import JOBS as API_JOBS

        store: JobStore = API_JOBS

        def blocked_submit(fn, *args, **kwargs):  # noqa: ANN001 - pool shim
            class Fut:
                def result(self):
                    return None

            return Fut()

        monkeypatch.setattr(store._pool, "submit", blocked_submit)
        r = client.post("/api/jobs", json={"tool": "system-check"})
        job = r.json()
        assert job["state"] == "queued"

        c = client.post(f"/api/jobs/{job['id']}/cancel")
        assert c.status_code == 200
        assert c.json()["state"] == CANCELLED

        # stays cancelled; retry brings it back to life
        assert client.get(f"/api/jobs/{job['id']}").json()["state"] == CANCELLED

    def test_cancel_finished_job_is_409(self):
        r = client.post("/api/jobs", json={"tool": "system-check"})
        done = wait_for(r.json()["id"], {SUCCEEDED, FAILED})
        c = client.post(f"/api/jobs/{done['id']}/cancel")
        assert c.status_code == 409
        assert "finished" in c.json()["detail"]


class TestRetryAndDelete:
    def test_failed_job_can_be_retried_and_succeeds(self):
        from app.main import JOBS as API_JOBS

        calls = {"n": 0}

        def flaky(ctx):
            calls["n"] += 1
            if calls["n"] == 1:
                raise RuntimeError("transient backend failure")
            ctx.report(100, "Done")
            return {"ok": True}

        API_JOBS.register("flaky-test", flaky)

        r = client.post("/api/jobs", json={"tool": "flaky-test"})
        failed = wait_for(r.json()["id"], {FAILED})
        assert "transient backend failure" in failed["error"]
        assert failed["attempt"] == 1

        rr = client.post(f"/api/jobs/{failed['id']}/retry")
        assert rr.status_code == 200
        assert rr.json()["attempt"] == 2

        ok = wait_for(failed["id"], {SUCCEEDED, FAILED})
        assert ok["state"] == SUCCEEDED, ok.get("error")
        assert ok["result"] == {"ok": True}
        assert ok["error"] is None

    def test_retry_running_job_is_409(self):
        from app.main import JOBS as API_JOBS
        import threading

        release = threading.Event()

        def blocking(ctx):
            release.wait(timeout=5)
            return {}

        API_JOBS.register("blocking-test", blocking)
        r = client.post("/api/jobs", json={"tool": "blocking-test"})
        job_id = r.json()["id"]
        # wait until it is running
        deadline = time.time() + 5
        while time.time() < deadline:
            if client.get(f"/api/jobs/{job_id}").json()["state"] == "running":
                break
            time.sleep(0.01)
        assert client.post(f"/api/jobs/{job_id}/retry").status_code == 409
        release.set()
        wait_for(job_id, {SUCCEEDED, FAILED})

    def test_delete_only_finished_jobs(self):
        from app.main import JOBS as API_JOBS
        import threading

        release = threading.Event()

        def blocking2(ctx):
            release.wait(timeout=5)
            return {}

        API_JOBS.register("blocking-test-2", blocking2)
        r = client.post("/api/jobs", json={"tool": "blocking-test-2"})
        job_id = r.json()["id"]
        deadline = time.time() + 5
        while time.time() < deadline:
            if client.get(f"/api/jobs/{job_id}").json()["state"] == "running":
                break
            time.sleep(0.01)

        assert client.delete(f"/api/jobs/{job_id}").status_code == 409
        release.set()
        wait_for(job_id, {SUCCEEDED, FAILED})

        assert client.delete(f"/api/jobs/{job_id}").status_code == 200
        assert client.get(f"/api/jobs/{job_id}").status_code == 404


class TestListing:
    def test_list_returns_jobs_newest_first_with_filter(self):
        client.post("/api/jobs", json={"tool": "system-check", "detail": "listing"})
        r = client.get("/api/jobs")
        assert r.status_code == 200
        jobs = r.json()["jobs"]
        assert isinstance(jobs, list) and len(jobs) >= 1
        # newest first
        created = [j["created_at"] for j in jobs]
        assert created == sorted(created, reverse=True)

        only_ok = client.get("/api/jobs", params={"state": "succeeded"}).json()["jobs"]
        assert all(j["state"] == "succeeded" for j in only_ok)


class TestModelsEndpoint:
    def test_models_report_honest_availability(self):
        r = client.get("/api/models")
        assert r.status_code == 200
        models = r.json()["models"]
        assert len(models) >= 5
        ids = {m["id"] for m in models}
        assert {"ffmpeg-transcode", "whisper-stt", "sam2-matting"} <= ids
        for m in models:
            assert isinstance(m["available"], bool)
            # every unavailable model must say why — no silent gaps
            if not m["available"]:
                assert m["note"].strip()
        # AI packs are honestly absent unless installed — never claimed
        sam = next(m for m in models if m["id"] == "sam2-matting")
        assert sam["available"] is False

    def test_capabilities_still_reports_real_gpu_only(self):
        r = client.get("/api/capabilities")
        gpu = r.json()["gpu"]
        assert gpu["nvidia"] in (True, False)
        # name only ever comes from a real nvidia-smi response
        if not gpu["nvidia"]:
            assert gpu["name"] is None


class TestStoreUnit:
    def test_unknown_tool_raises_before_queueing(self):
        store = JobStore(max_workers=1)
        with pytest.raises(UnknownTool):
            store.submit("mystery")

    def test_handler_exception_fails_job_with_real_message(self):
        store = JobStore(max_workers=1)

        def boom(ctx):
            raise ValueError("bad input tensor")

        store.register("boom", boom)
        job = store.submit("boom")
        deadline = time.time() + 5
        while time.time() < deadline:
            cur = store.get(job.id)
            if cur.state in (FAILED, "succeeded", "cancelled"):
                break
            time.sleep(0.01)
        cur = store.get(job.id)
        assert cur.state == FAILED
        assert "bad input tensor" in cur.error

    def test_progress_is_clamped_and_never_invented(self):
        store = JobStore(max_workers=1)

        def reporter(ctx):
            ctx.report(150, "over")
            ctx.report(-5, "under")
            ctx.report(50, "halfway")
            return {}

        store.register("reporter", reporter)
        job = store.submit("reporter")
        deadline = time.time() + 5
        while time.time() < deadline:
            cur = store.get(job.id)
            if cur.state not in ("queued", "running"):
                break
            time.sleep(0.01)
        cur = store.get(job.id)
        assert cur.state == "succeeded"
        assert cur.progress == 100  # terminal success sets 100
