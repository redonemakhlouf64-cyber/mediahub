"""In-memory job queue — submit / progress / cancel / retry / results.

Honest by design:
- handlers are registered explicitly; submitting an unknown tool is rejected
  with a clear error instead of enqueueing fake work
- progress and step text come from the running handler itself — the queue
  never invents numbers
- cancellation is cooperative and reported as ``cancelled``, never as
  success; a handler that raises fails the job with the real exception

The queue is process-local (Phase 1): no persistence, no clustering claims.
"""

from __future__ import annotations

import platform
import shutil
import subprocess
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field, replace
from typing import Any, Callable

QUEUED = "queued"
RUNNING = "running"
SUCCEEDED = "succeeded"
FAILED = "failed"
CANCELLED = "cancelled"
STATES = (QUEUED, RUNNING, SUCCEEDED, FAILED, CANCELLED)
FINISHED_STATES = (SUCCEEDED, FAILED, CANCELLED)

Handler = Callable[["JobContext"], dict]


class UnknownTool(KeyError):
    """Raised when a job is submitted for a tool with no registered handler."""


class JobCancelled(Exception):
    """Raised by a handler (via ctx.raise_if_cancelled) to abort cooperatively."""


class JobStateError(RuntimeError):
    """Raised for invalid transitions (cancel/retry on a finished job etc.)."""


@dataclass
class Job:
    id: str
    tool: str
    detail: str = ""
    state: str = QUEUED
    progress: int = 0
    step: str = ""
    error: str | None = None
    result: dict | None = None
    attempt: int = 1
    cancel_requested: bool = False
    created_at: float = field(default_factory=time.time)
    updated_at: float = field(default_factory=time.time)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "tool": self.tool,
            "detail": self.detail,
            "state": self.state,
            "progress": self.progress,
            "step": self.step,
            "error": self.error,
            "result": self.result,
            "attempt": self.attempt,
            "cancel_requested": self.cancel_requested,
            "created_at": self.created_at,
            "updated_at": self.updated_at,
        }


class JobContext:
    """What a handler sees: progress reporting and cooperative cancellation."""

    def __init__(self, store: "JobStore", job_id: str) -> None:
        self._store = store
        self._job_id = job_id

    @property
    def cancelled(self) -> bool:
        return self._store.is_cancel_requested(self._job_id)

    def report(self, progress: int, step: str | None = None) -> None:
        self._store.update_progress(self._job_id, progress, step)

    def raise_if_cancelled(self) -> None:
        if self.cancelled:
            raise JobCancelled()


class JobStore:
    """Thread-safe job registry backed by a small worker pool."""

    def __init__(self, max_workers: int = 2, max_jobs: int = 200) -> None:
        self._lock = threading.Lock()
        self._jobs: dict[str, Job] = {}
        self._order: list[str] = []
        self._handlers: dict[str, Handler] = {}
        self._pool = ThreadPoolExecutor(
            max_workers=max_workers, thread_name_prefix="kaleido-job"
        )
        self._max_jobs = max_jobs

    # ------------------------------------------------------------- handlers
    def register(self, tool: str, handler: Handler) -> None:
        with self._lock:
            self._handlers[tool] = handler

    def has_handler(self, tool: str) -> bool:
        with self._lock:
            return tool in self._handlers

    # ------------------------------------------------------------ lifecycle
    def submit(self, tool: str, detail: str = "") -> Job:
        with self._lock:
            if tool not in self._handlers:
                raise UnknownTool(
                    f"No handler registered for tool “{tool}” — this backend "
                    "cannot run it (nothing was queued)."
                )
            job = Job(id=uuid.uuid4().hex[:12], tool=tool, detail=detail)
            self._jobs[job.id] = job
            self._order.append(job.id)
            self._evict_locked()
            copy = replace(job)
        self._pool.submit(self._run, job.id)
        return copy

    def _run(self, job_id: str) -> None:
        with self._lock:
            job = self._jobs.get(job_id)
            if job is None:
                return
            if job.state == CANCELLED or job.cancel_requested:
                # cancelled while queued — never start the handler
                job.state = CANCELLED
                job.step = job.step or "Cancelled before start"
                job.updated_at = time.time()
                return
            job.state = RUNNING
            job.step = job.step or "Starting"
            job.updated_at = time.time()
            handler = self._handlers.get(job.tool)

        ctx = JobContext(self, job_id)
        try:
            if handler is None:  # pragma: no cover - guarded by submit()
                raise UnknownTool(f"No handler for “{job.tool}”.")
            result = handler(ctx)
            with self._lock:
                job = self._jobs.get(job_id)
                if job is None:
                    return
                job.updated_at = time.time()
                if job.cancel_requested:
                    job.state = CANCELLED
                    job.step = "Cancelled"
                else:
                    job.state = SUCCEEDED
                    job.progress = 100
                    job.step = "Done"
                    job.result = result if isinstance(result, dict) else {"value": result}
        except JobCancelled:
            with self._lock:
                job = self._jobs.get(job_id)
                if job is None:
                    return
                job.state = CANCELLED
                job.step = "Cancelled"
                job.updated_at = time.time()
        except Exception as exc:  # noqa: BLE001 - the failure IS the result
            with self._lock:
                job = self._jobs.get(job_id)
                if job is None:
                    return
                job.state = FAILED
                job.error = f"{type(exc).__name__}: {exc}"
                job.step = "Failed"
                job.updated_at = time.time()

    # -------------------------------------------------------------- queries
    def get(self, job_id: str) -> Job | None:
        with self._lock:
            job = self._jobs.get(job_id)
            return replace(job) if job else None

    def list(self, state: str | None = None) -> list[Job]:
        with self._lock:
            jobs = [self._jobs[i] for i in self._order if i in self._jobs]
        if state is not None:
            jobs = [j for j in jobs if j.state == state]
        return [replace(j) for j in reversed(jobs)]

    # ----------------------------------------------------------- transitions
    def is_cancel_requested(self, job_id: str) -> bool:
        with self._lock:
            job = self._jobs.get(job_id)
            return bool(job and job.cancel_requested)

    def update_progress(self, job_id: str, progress: int, step: str | None) -> None:
        with self._lock:
            job = self._jobs.get(job_id)
            if job is None or job.state != RUNNING:
                return
            job.progress = max(0, min(100, int(progress)))
            if step is not None:
                job.step = step
            job.updated_at = time.time()

    def cancel(self, job_id: str) -> Job:
        with self._lock:
            job = self._jobs.get(job_id)
            if job is None:
                raise KeyError(job_id)
            if job.state in FINISHED_STATES:
                raise JobStateError(
                    f"Job {job_id} already finished ({job.state}) — nothing to cancel."
                )
            job.cancel_requested = True
            job.updated_at = time.time()
            if job.state == QUEUED:
                # the pool task will observe this and skip the handler
                job.state = CANCELLED
                job.step = "Cancelled before start"
            return replace(job)

    def retry(self, job_id: str) -> Job:
        with self._lock:
            job = self._jobs.get(job_id)
            if job is None:
                raise KeyError(job_id)
            if job.state not in (FAILED, CANCELLED):
                raise JobStateError(
                    f"Only failed or cancelled jobs can be retried (job is {job.state})."
                )
            job.state = QUEUED
            job.progress = 0
            job.step = "Queued for retry"
            job.error = None
            job.result = None
            job.cancel_requested = False
            job.attempt += 1
            job.updated_at = time.time()
            copy = replace(job)
        self._pool.submit(self._run, job_id)
        return copy

    def delete(self, job_id: str) -> None:
        with self._lock:
            job = self._jobs.get(job_id)
            if job is None:
                raise KeyError(job_id)
            if job.state not in FINISHED_STATES:
                raise JobStateError(
                    f"Job {job_id} is {job.state} — cancel it before deleting."
                )
            del self._jobs[job_id]
            self._order.remove(job_id)

    # ------------------------------------------------------------ housekeeping
    def _evict_locked(self) -> None:
        """Drop the oldest finished jobs beyond the cap (never active ones)."""
        while len(self._order) > self._max_jobs:
            for jid in self._order:
                job = self._jobs.get(jid)
                if job is not None and job.state in FINISHED_STATES:
                    del self._jobs[jid]
                    self._order.remove(jid)
                    break
            else:
                return  # everything active — keep growing rather than lose work


# --------------------------------------------------------------------- models
def detect_models() -> list[dict[str, Any]]:
    """Honest model availability: every ``available`` flag comes from real
    detection on this host — nothing is claimed without evidence."""
    ffmpeg = shutil.which("ffmpeg") is not None
    ytdlp = shutil.which("yt-dlp") is not None
    whisper = shutil.which("whisper") is not None
    demucs = shutil.which("demucs") is not None

    def entry(mid: str, task: str, ok: bool, yes: str, no: str) -> dict[str, Any]:
        return {
            "id": mid,
            "task": task,
            "available": ok,
            "note": yes if ok else no,
        }

    return [
        entry(
            "ffmpeg-transcode",
            "transcode",
            ffmpeg,
            "ffmpeg found on this host — server-side transcode enabled.",
            "ffmpeg not found on this host — server-side transcode unavailable.",
        ),
        entry(
            "yt-dlp-extractors",
            "extraction",
            ytdlp,
            "yt-dlp installed — platform extractors enabled.",
            "yt-dlp not installed — platform extractors unavailable (direct URLs only).",
        ),
        entry(
            "whisper-stt",
            "transcription",
            whisper,
            "Whisper CLI found — subtitle transcription enabled.",
            "Whisper not installed — transcription unavailable.",
        ),
        entry(
            "demucs-separation",
            "source-separation",
            demucs,
            "Demucs found — vocal/instrument separation enabled.",
            "Demucs not installed — source separation unavailable.",
        ),
        entry(
            "sam2-matting",
            "matting",
            False,
            "",
            "Not bundled with this backend — AI matting requires the optional model pack.",
        ),
        entry(
            "rvm-matting",
            "matting",
            False,
            "",
            "Not bundled with this backend — video matting requires the optional model pack.",
        ),
        entry(
            "nllb-translate",
            "translation",
            False,
            "",
            "No local translation model installed — subtitle translation unavailable.",
        ),
    ]


def _system_check(ctx: JobContext) -> dict:
    """Built-in handler: a real capability probe of this host."""
    ctx.report(10, "Checking Python runtime")
    ctx.raise_if_cancelled()

    import os

    info: dict[str, Any] = {
        "python": platform.python_version(),
        "platform": platform.platform(),
        "cpu_count": os.cpu_count(),
    }

    ctx.report(40, "Locating ffmpeg")
    ctx.raise_if_cancelled()
    info["ffmpeg"] = shutil.which("ffmpeg")

    ctx.report(65, "Reading memory total")
    ctx.raise_if_cancelled()
    mem_total = None
    try:
        with open("/proc/meminfo", encoding="ascii", errors="ignore") as fh:
            for line in fh:
                if line.startswith("MemTotal:"):
                    mem_total = int(line.split()[1])
                    break
    except OSError:
        mem_total = None
    info["memory_total_kb"] = mem_total

    ctx.report(85, "Probing GPU via nvidia-smi")
    ctx.raise_if_cancelled()
    gpu_name = None
    if shutil.which("nvidia-smi"):
        try:
            out = subprocess.run(
                ["nvidia-smi", "--query-gpu=name", "--format=csv,noheader"],
                capture_output=True,
                text=True,
                timeout=5,
                check=False,
            )
            if out.returncode == 0 and out.stdout.strip():
                gpu_name = out.stdout.strip().splitlines()[0]
        except Exception:  # noqa: BLE001 - probe failure means "no GPU info"
            gpu_name = None
    info["gpu"] = {"nvidia": gpu_name is not None, "name": gpu_name}

    ctx.report(100, "Done")
    return info


# Process-wide singleton used by the API.
JOBS = JobStore()
JOBS.register("system-check", _system_check)
