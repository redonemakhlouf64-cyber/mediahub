"""Security-critical URL validation tests."""

import pytest

from app.security.urls import InvalidURLError, safe_filename, validate_url


class TestValidateURL:
    def test_accepts_public_https(self):
        assert validate_url("https://example.com/video.mp4") == "https://example.com/video.mp4"

    def test_rejects_empty(self):
        with pytest.raises(InvalidURLError):
            validate_url("   ")

    def test_rejects_non_http_schemes(self):
        for bad in ("ftp://example.com/x", "file:///etc/passwd", "javascript:alert(1)", "data:text/html,x"):
            with pytest.raises(InvalidURLError):
                validate_url(bad)

    def test_rejects_embedded_credentials(self):
        with pytest.raises(InvalidURLError):
            validate_url("https://user:pass@example.com/a")

    def test_rejects_loopback_ip_literal(self):
        with pytest.raises(InvalidURLError):
            validate_url("http://127.0.0.1/x")
        with pytest.raises(InvalidURLError):
            validate_url("http://[::1]/x")

    def test_rejects_private_ranges(self):
        for bad in (
            "http://10.0.0.5/x",
            "http://192.168.1.1/x",
            "http://172.16.0.1/x",
            "http://169.254.169.254/latest/meta-data",  # cloud metadata endpoint
        ):
            with pytest.raises(InvalidURLError):
                validate_url(bad)

    def test_rejects_overlong(self):
        with pytest.raises(InvalidURLError):
            validate_url("https://example.com/" + "a" * 5000)

    def test_rejects_space_hostname(self):
        with pytest.raises(InvalidURLError):
            validate_url("https://bad host.com/x")


class TestSafeFilename:
    def test_strips_traversal(self):
        assert safe_filename("../../etc/passwd") == "passwd"

    def test_replaces_unsafe_symbols(self):
        assert safe_filename('a<b>c:d"e|f?g*h.mp4') == "a_b_c_d_e_f_g_h.mp4"

    def test_empty_fallback(self):
        assert safe_filename("...") == "download"

    def test_caps_length(self):
        assert len(safe_filename("x" * 500)) <= 180
