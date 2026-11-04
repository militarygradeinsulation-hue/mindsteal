"""Optional authenticated Crawl4AI adapter for Mindprint's existing server-side crawler."""
import asyncio
import ipaddress
import os
import socket
import time
from collections import OrderedDict
from urllib.parse import urlparse

from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field
from crawl4ai import AsyncWebCrawler, BrowserConfig, CrawlerRunConfig, CacheMode

app = FastAPI(title="Mindprint Crawl4AI adapter", docs_url=None, redoc_url=None)
TOKEN = os.getenv("AETHERIS_CRAWL_API_KEY", "")
MAX_CONCURRENT = max(1, min(4, int(os.getenv("CRAWL_MAX_CONCURRENT", "2"))))
CACHE_TTL = max(60, min(86400, int(os.getenv("CRAWL_CACHE_SECONDS", "21600"))))
_semaphore = asyncio.Semaphore(MAX_CONCURRENT)
_cache: OrderedDict[str, tuple[float, str]] = OrderedDict()
_cache_lock = asyncio.Lock()

class ScrapeRequest(BaseModel):
    url: str = Field(min_length=12, max_length=2048)
    include_html: bool = False

def public_https(url: str) -> bool:
    """Reject private/reserved targets; deployment must *also* restrict network egress."""
    try:
        parsed = urlparse(url)
        if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
            return False
        if parsed.port not in (None, 443):
            return False
        host = parsed.hostname.rstrip(".").lower()
        if host in ("localhost",) or host.endswith((".localhost", ".local", ".internal")):
            return False
        try:
            addresses = socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)
        except (OSError, ValueError):
            return False
        return bool(addresses) and all(
            ipaddress.ip_address(item[4][0]).is_global for item in addresses
        )
    except (ValueError, OSError):
        return False

@app.get("/health")
async def health():
    return {"ok": True, "engine": "crawl4ai"}

@app.post("/v1/scrape")
async def scrape(payload: ScrapeRequest, authorization: str | None = Header(default=None)):
    if not TOKEN or authorization != f"Bearer {TOKEN}":
        raise HTTPException(status_code=401, detail="Unauthorized")
    if not public_https(payload.url):
        raise HTTPException(status_code=400, detail="Only public HTTPS URLs are allowed")
    now = time.monotonic()
    async with _cache_lock:
        cached = _cache.get(payload.url)
        if cached and now - cached[0] < CACHE_TTL:
            return {"success": True, "markdown": cached[1], "method": "crawl4ai",
                    "cached": True, "cost_units": 0}
    async with _semaphore:
        try:
            browser = BrowserConfig(headless=True)
            config = CrawlerRunConfig(
                cache_mode=CacheMode.BYPASS,
                page_timeout=18000,
                word_count_threshold=25,
                check_robots_txt=True,
            )
            async with AsyncWebCrawler(config=browser) as crawler:
                result = await asyncio.wait_for(crawler.arun(url=payload.url, config=config), timeout=25)
            final_url = getattr(result, "url", payload.url)
            if (not public_https(final_url) or
                urlparse(final_url).hostname != urlparse(payload.url).hostname):
                raise HTTPException(status_code=422, detail="Redirect rejected")
            markdown_value = getattr(result, "markdown", "") or ""
            # Crawl4AI may return a markdown result object rather than a string.
            if not isinstance(markdown_value, str):
                markdown_value = getattr(markdown_value, "fit_markdown", "") or getattr(markdown_value, "raw_markdown", "")
            markdown = str(markdown_value).strip()[:30000]
            if not result.success or len(markdown) < 120:
                return {"success": False, "markdown": "", "method": "crawl4ai",
                        "cached": False, "cost_units": 0, "error": "Page unavailable or insufficient public text"}
            async with _cache_lock:
                _cache[payload.url] = (time.monotonic(), markdown)
                _cache.move_to_end(payload.url)
                while len(_cache) > 200:
                    _cache.popitem(last=False)
            return {"success": True, "markdown": markdown, "method": "crawl4ai",
                    "cached": False, "cost_units": 0}
        except HTTPException:
            raise
        except asyncio.TimeoutError:
            return {"success": False, "markdown": "", "method": "crawl4ai",
                    "cached": False, "cost_units": 0, "error": "Crawl timed out"}
        except Exception:
            return {"success": False, "markdown": "", "method": "crawl4ai",
                    "cached": False, "cost_units": 0, "error": "Crawl failed"}
