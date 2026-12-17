"""Scrapling reader for the Aetheris local stack (BSD-3-Clause library).

POST /read {"url": "..."} -> {"ok": true, "status": 200, "title": "...", "markdown": "..."}
Only the adapter calls this (inside Docker); it is never published by the tunnel.
First a fast browser-like request (Chrome TLS fingerprint, real headers). If the
site blocks it or returns too little text, a stealth headless browser tries once,
including the Cloudflare check page.
"""
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from scrapling.fetchers import Fetcher, StealthyFetcher

BLOCKED = {401, 403, 429, 503}
MIN_TEXT = 300


def page_result(page):
    title = ""
    try:
        title = (page.css("title::text").get() or "").strip()
    except Exception:
        pass
    try:
        md = page.markdown(main_content_only=True) or page.markdown()
    except Exception:
        md = str(page.get_all_text())
    return {"ok": True, "status": int(page.status), "title": title[:200], "markdown": str(md)[:120000]}


def read(url):
    fast = None
    try:
        page = Fetcher.get(url, impersonate="chrome", stealthy_headers=True, timeout=20, retries=1)
        fast = page_result(page)
        if page.status not in BLOCKED and len(fast["markdown"]) >= MIN_TEXT:
            return fast
    except Exception:
        pass
    try:
        page = StealthyFetcher.fetch(url, headless=True, solve_cloudflare=True, network_idle=True, timeout=45000, block_ads=True)
        slow = page_result(page)
        if len(slow["markdown"]) >= len((fast or {}).get("markdown", "")):
            return slow
    except Exception:
        pass
    return fast or {"ok": False, "error": "unreadable"}


class Handler(BaseHTTPRequestHandler):
    def _send(self, code, body):
        data = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("content-type", "application/json")
        self.send_header("content-length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        self._send(200, {"ok": True}) if self.path == "/health" else self._send(404, {"ok": False})

    def do_POST(self):
        if self.path != "/read":
            return self._send(404, {"ok": False})
        try:
            n = int(self.headers.get("content-length") or 0)
            url = json.loads(self.rfile.read(min(n, 65536)) or b"{}").get("url", "")
        except Exception:
            return self._send(400, {"ok": False, "error": "bad request"})
        if not isinstance(url, str) or not url.startswith(("http://", "https://")):
            return self._send(400, {"ok": False, "error": "url"})
        self._send(200, read(url))

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", 8090), Handler).serve_forever()
