"""Provider registry and API tests."""

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.providers.base import ALL_STATUSES, ProviderUnavailable
from app.providers.registry import (
    ArchiveProvider,
    DirectProvider,
    YouTubeProvider,
    _load_providers,
    detect,
    provider_statuses,
    resolve,
)

client = TestClient(app)


class TestDetection:
    def test_direct_mp4(self):
        assert isinstance(detect("https://example.com/a/b.mp4"), DirectProvider)

    def test_youtube(self):
        assert isinstance(detect("https://www.youtube.com/watch?v=abc"), YouTubeProvider)
        assert isinstance(detect("https://youtu.be/abc"), YouTubeProvider)

    def test_tiktok_and_x(self):
        assert detect("https://www.tiktok.com/@u/video/1").id == "tiktok"
        assert detect("https://x.com/u/status/1").id == "x"

    def test_archive(self):
        assert isinstance(detect("https://archive.org/details/movies_sample"), ArchiveProvider)

    def test_unknown(self):
        assert detect("https://example.com/page") is None


class TestResolve:
    def test_direct_resolve(self):
        media = resolve("https://example.com/videos/clip.mp4")
        assert media.source == "direct"
        assert media.formats[0].ext == "mp4"
        assert media.title == "clip.mp4"

    def test_unsupported_url_is_honest(self):
        with pytest.raises(ProviderUnavailable):
            resolve("https://example.com/page")

    def test_extractor_without_backend_reports_unavailable(self):
        with pytest.raises(ProviderUnavailable) as exc:
            resolve("https://www.youtube.com/watch?v=abc")
        assert "not installed" in str(exc.value)

    def test_private_url_blocked(self):
        with pytest.raises(ProviderUnavailable):
            resolve("http://192.168.0.10/video.mp4")


class TestAPI:
    def test_health(self):
        r = client.get("/api/health")
        assert r.status_code == 200
        body = r.json()
        assert body["status"] == "ok"
        assert body["providers_total"] >= 15
        assert isinstance(body["ffmpeg"], bool)

    def test_capabilities(self):
        r = client.get("/api/capabilities")
        assert r.status_code == 200
        body = r.json()
        assert len(body["providers"]) >= 15
        ids = {p["id"] for p in body["providers"]}
        assert {"direct", "archive", "youtube"} <= ids
        # honesty: platform extractors are unavailable without the stack
        yt = next(p for p in body["providers"] if p["id"] == "youtube")
        assert yt["available"] is False

    def test_resolve_endpoint_direct(self):
        r = client.post(
            "/api/download/resolve", json={"url": "https://example.com/a.mp4"}
        )
        assert r.status_code == 200
        assert r.json()["formats"][0]["ext"] == "mp4"

    def test_resolve_endpoint_youtube_503(self):
        r = client.post(
            "/api/download/resolve",
            json={"url": "https://www.youtube.com/watch?v=x"},
        )
        assert r.status_code == 503
        assert "not installed" in r.json()["detail"]

    def test_resolve_endpoint_private_url_503(self):
        r = client.post(
            "/api/download/resolve", json={"url": "http://127.0.0.1/a.mp4"}
        )
        assert r.status_code == 503


class TestProviderStatuses:
    """The six-status vocabulary must be used truthfully, per module."""

    def test_every_status_in_vocabulary(self):
        for p in provider_statuses():
            assert p["status"] in ALL_STATUSES, p["id"]

    def test_truthful_static_statuses(self):
        by_id = {p["id"]: p for p in provider_statuses()}
        # works end-to-end in this build
        assert by_id["archive"]["status"] == "available"
        # conditional: browser transfer depends on the host allowing CORS
        assert by_id["direct"]["status"] == "limited"
        # never bypasses authentication
        assert by_id["linkedin"]["status"] == "auth_required"
        # no reliable permitted extractor exists
        assert by_id["threads"]["status"] == "unsupported"
        # platform extractors are honestly not installed in this build
        for pid in ("youtube", "tiktok", "instagram", "facebook", "reddit",
                    "x", "pinterest", "vimeo", "dailymotion", "twitch",
                    "soundcloud", "tumblr"):
            assert by_id[pid]["status"] == "backend_required", pid

    def test_every_provider_explains_itself(self):
        for p in provider_statuses():
            assert p["note"].strip(), f"{p['id']} has no honest note"
            if p["status"] != "available":
                # anything not fully available offers an official alternative
                # or is a direct URL (no single official service)
                if p["id"] != "direct":
                    assert p["official"], f"{p['id']} offers no official alternative"

    def test_available_flag_matches_status(self):
        for p in provider_statuses():
            assert p["available"] == (p["status"] in ("available", "limited"))

    def test_providers_endpoint(self):
        r = client.get("/api/download/providers")
        assert r.status_code == 200
        body = r.json()
        assert len(body["providers"]) >= 16
        assert body["errors"] == []
        ids = {p["id"] for p in body["providers"]}
        assert {"direct", "archive", "youtube", "threads", "linkedin"} <= ids

    def test_honest_failure_messages_differ_by_status(self):
        with pytest.raises(ProviderUnavailable) as li:
            resolve("https://www.linkedin.com/in/someone")
        assert "authenticated" in str(li.value).lower() and "never bypasses" in str(li.value).lower()
        with pytest.raises(ProviderUnavailable) as th:
            resolve("https://www.threads.net/@u/post/1")
        assert "permitted" in str(th.value).lower()
        with pytest.raises(ProviderUnavailable) as yt:
            resolve("https://www.youtube.com/watch?v=x")
        assert "not installed" in str(yt.value)

    def test_one_broken_module_cannot_break_the_registry(self, monkeypatch):
        import importlib

        real_import = importlib.import_module

        def fake_import(name, package=None):
            if name == ".twitch":
                raise ImportError("simulated broken provider module")
            return real_import(name, package)

        monkeypatch.setattr(
            "app.providers.registry.importlib.import_module", fake_import
        )
        providers, errors = _load_providers()
        assert len(providers) == len(provider_statuses()) - 1
        assert any("twitch" in e for e in errors)
        # detection still works for every surviving provider
        assert detect("https://www.youtube.com/watch?v=x").id == "youtube"
        assert detect("https://example.com/a.mp4").id == "direct"
