// Aetheris Crawl adapter for a self-hosted Firecrawl on your own PC.
// MindPrint calls POST /v1/scrape and POST /v1/crawl with a Bearer key
// (AC_CRAWL_BASE_URL + AC_API_KEY). This adapter checks that key, translates
// the request to Firecrawl's API and returns the shape MindPrint expects.
// Self-hosted Firecrawl has no login of its own, so never expose it directly:
// only this adapter is published through the tunnel.
import http from "node:http";
import { timingSafeEqual } from "node:crypto";

const KEY = process.env.AC_API_KEY || "";
const FC = (process.env.FIRECRAWL_URL || "http://host.docker.internal:3002").replace(/\/$/, "");
const PORT = Number(process.env.PORT || 8080);
// Second reader: Scrapling (scrapling_server.py), used when Firecrawl is blocked, down or returns too little text.
const SCRAPLING = (process.env.SCRAPLING_URL || "").replace(/\/$/, "");
const MAX_BODY = 64 * 1024, TIMEOUT = 45_000;
if (KEY.length < 24) { console.error("AC_API_KEY must be set (24+ characters)."); process.exit(1); }

const send = (res, status, body) => { const s = JSON.stringify(body); res.writeHead(status, { "content-type": "application/json", "content-length": Buffer.byteLength(s) }); res.end(s); };
const authed = (req) => {
  const got = Buffer.from((req.headers.authorization || "").replace(/^Bearer\s+/i, "")), want = Buffer.from(KEY);
  return got.length === want.length && timingSafeEqual(got, want);
};
const readJson = (req) => new Promise((resolve, reject) => {
  let n = 0; const parts = [];
  req.on("data", c => { n += c.length; if (n > MAX_BODY) { reject(new Error("too large")); req.destroy(); } else parts.push(c); });
  req.on("end", () => { try { resolve(JSON.parse(Buffer.concat(parts).toString("utf8") || "{}")); } catch (e) { reject(e); } });
  req.on("error", reject);
});
const publicUrl = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) && !/^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.0\.0\.0|\[)/.test(x.hostname) ? x.href : null; } catch { return null; } };
async function fc(path, body) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), TIMEOUT);
  try {
    const r = await fetch(FC + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: ctl.signal });
    const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch { /* not JSON */ }
    return { status: r.status, json };
  } finally { clearTimeout(t); }
}
async function scrapling(url) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 75_000);
  try {
    const r = await fetch(SCRAPLING + "/read", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url }), signal: ctl.signal });
    return r.ok ? await r.json() : null;
  } catch { return null; } finally { clearTimeout(t); }
}
// Try Firecrawl's v1 API first, then v2 (newer releases).
async function fcAny(v1, v2, body1, body2) {
  const a = await fc(v1, body1);
  if (a.status !== 404) return a;
  return fc(v2, body2 ?? body1);
}

http.createServer(async (req, res) => {
  try {
    if (req.method === "GET" && req.url === "/health") return send(res, 200, { ok: true });
    if (req.method !== "POST") return send(res, 405, { success: false, error: "method" });
    if (!authed(req)) return send(res, 401, { success: false, error: "unauthorized" });
    const body = await readJson(req), url = publicUrl(body.url);
    if (!url) return send(res, 400, { success: false, error: "url" });
    if (req.url === "/v1/scrape") {
      let r = { status: 502, json: null };
      try { r = await fcAny("/v1/scrape", "/v2/scrape", { url, formats: ["markdown"], onlyMainContent: true, timeout: 30000 }); } catch { /* Firecrawl down: try Scrapling */ }
      const data = r.json?.data, code = data?.metadata?.statusCode ?? 200;
      const good = r.status < 400 && data && code < 400 && (data.markdown || "").length >= 300;
      if (!good && SCRAPLING) {
        const s = await scrapling(url);
        if (s?.ok && (s.markdown || "").length > (data?.markdown || "").length)
          return send(res, 200, { success: true, data: { markdown: s.markdown, metadata: { title: s.title, statusCode: s.status ?? 200 } } });
      }
      if (r.status >= 400 || !data) return send(res, r.status === 429 ? 429 : 502, { success: false, error: "firecrawl " + r.status });
      return send(res, 200, { success: true, data: { markdown: data.markdown || "", metadata: { title: data.metadata?.title, statusCode: code } } });
    }
    if (req.url === "/v1/crawl") {
      const limit = Math.min(Number(body.limit) || 8, 25);
      const r = await fcAny("/v1/map", "/v2/map", { url, limit, includeSubdomains: false });
      const raw = r.json?.links ?? r.json?.data?.links ?? [];
      const links = raw.map(l => (typeof l === "string" ? l : l?.url)).filter(Boolean).slice(0, limit);
      if (r.status >= 400) return send(res, r.status === 429 ? 429 : 502, { success: false, error: "firecrawl " + r.status });
      return send(res, 200, { success: true, data: { links } });
    }
    return send(res, 404, { success: false, error: "path" });
  } catch (e) {
    return send(res, e?.name === "AbortError" ? 504 : 400, { success: false, error: e?.name === "AbortError" ? "timeout" : "bad request" });
  }
}).listen(PORT, () => console.log("Aetheris Crawl adapter on :" + PORT + " -> " + FC));
