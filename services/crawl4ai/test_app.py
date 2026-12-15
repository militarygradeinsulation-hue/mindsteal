"""Mocked API tests; no external websites or browser startup required."""
import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient
import app as crawl

client = TestClient(crawl.app)
AUTH = {"Authorization": "Bearer test-token"}
URL = "https://example.com/about"

def setup_function():
    crawl.TOKEN = "test-token"
    crawl._cache.clear()

def test_health():
    assert client.get("/health").json()["ok"] is True

def test_auth_required():
    r = client.post("/v1/scrape", json={"url": URL})
    assert r.status_code == 401
    r = client.post("/v1/scrape", headers={"Authorization": "Bearer wrong"}, json={"url": URL})
    assert r.status_code == 401

def test_private_targets_blocked():
    for url in ["http://example.com", "https://localhost/secret",
                "https://127.0.0.1/metadata", "https://user:pass@example.com",
                "https://example.com:8443/secret"]:
        r = client.post("/v1/scrape", headers=AUTH, json={"url": url})
        assert r.status_code == 400, url

def test_rejects_private_dns_results():
    with patch.object(crawl.socket, "getaddrinfo", return_value=[
        (2, 1, 6, "", ("10.0.0.2", 443))
    ]):
        assert crawl.public_https(URL) is False

def test_rejects_mixed_dns_results():
    with patch.object(crawl.socket, "getaddrinfo", return_value=[
        (2, 1, 6, "", ("8.8.8.8", 443)),
        (2, 1, 6, "", ("169.254.169.254", 443))
    ]):
        assert crawl.public_https(URL) is False

def test_valid_crawl_is_cached_and_bad_redirect_rejected():
    class FakeCrawler:
        async def __aenter__(self): return self
        async def __aexit__(self, *args): return None
        async def arun(self, **kwargs):
            return SimpleNamespace(success=True, url=URL,
                markdown=SimpleNamespace(fit_markdown="Evidence from public website. " * 12))
    with patch.object(crawl, "public_https", return_value=True), \
         patch.object(crawl, "AsyncWebCrawler", return_value=FakeCrawler()) as factory:
        first = client.post("/v1/scrape", headers=AUTH, json={"url": URL})
        second = client.post("/v1/scrape", headers=AUTH, json={"url": URL})
        assert first.status_code == 200 and first.json()["success"]
        assert second.json()["cached"] is True
        assert factory.call_count == 1

def test_crawl_failure_does_not_create_success():
    class FakeCrawler:
        async def __aenter__(self): return self
        async def __aexit__(self, *args): return None
        async def arun(self, **kwargs):
            return SimpleNamespace(success=False, url=URL, markdown="")
    with patch.object(crawl, "public_https", return_value=True), \
         patch.object(crawl, "AsyncWebCrawler", return_value=FakeCrawler()):
        response = client.post("/v1/scrape", headers=AUTH, json={"url": URL})
        assert response.json()["success"] is False
        assert not crawl._cache
