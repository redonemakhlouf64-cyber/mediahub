"""Provider registry and API tests."""

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.providers.base import ProviderUnavailable
from app.providers.registry import (
    ArchiveProvider,
    DirectProvider,
    YouTubeProvider,
    detect,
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
