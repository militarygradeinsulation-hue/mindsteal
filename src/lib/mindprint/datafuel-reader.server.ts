// Server-only DataFuel public-page reader. Never store or log credentials.
// Basic plain HTTP retrieval only; no premium proxy, browser or retry charges.
export type DataFuelResult = { ok: true; text: string; status: number } |
  { ok: false; reason: "authentication" | "quota_exhausted" | "rate_limited" | "blocked" | "upstream_error" | "invalid_response" | "unreadable_content" | "timeout"; status?: number };

export async function fetchDataFuelPage(url: string, key: string, fetcher: typeof fetch = fetch, timeoutMs = 12000): Promise<DataFuelResult> {
  let target: URL;
  try { target = new URL(url); } catch { return { ok: false, reason: "blocked" }; }
  const host = target.hostname.toLowerCase();
  // Reject credentials, literal IPs, local names and social/login-only surfaces.
  if (!["http:", "https:"].includes(target.protocol) || target.username || target.password ||
      target.port || !host.includes(".") || /^[\d.]+$/.test(host) || host.includes(":") ||
      /(^|\.)(localhost|local|internal|test|invalid|onion|linkedin\.com|facebook\.com|instagram\.com|x\.com|twitter\.com|tiktok\.com|threads\.net)$/.test(host)) {
    return { ok: false, reason: "blocked" };
  }
  if (!key.trim()) return { ok: false, reason: "authentication" };
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeoutMs);
  try {
    const response = await fetcher("https://scraping-api.datafuel.ai/api/v1/task", {
      method: "POST", signal: abort.signal, redirect: "error",
      headers: { "X-API-Key": key.trim(), "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
      body: JSON.stringify({ type: "unlocker", proxy_type: "Basic", attributes: { url: target.href, result_format: "markdown", main_content_only: true, js_rendering: false } }),
    });
    const status = response.status;
    if (status !== 200) return { ok: false, status, reason: status === 401 || status === 403 ? "authentication" : status === 402 ? "quota_exhausted" : status === 429 ? "rate_limited" : status === 202 ? "timeout" : "upstream_error" };
    const payload = await response.json().catch(() => null);
    if (!payload || typeof payload !== "object" || !payload.result) return { ok: false, status, reason: "invalid_response" };
    const result = payload.result;
    const targetStatus = Number(result.status_code);
    if (payload.status === "failed" || result.blocked === true || payload.blocked === true ||
        !Number.isInteger(targetStatus) || targetStatus < 200 || targetStatus >= 300) {
      return { ok: false, status, reason: "blocked" };
    }
    const text = typeof result.data === "string" ? result.data.trim() : "";
    if (text.length < 170 || /just a moment|attention required|cf-browser-verification|verify you are human|access denied|sign in to continue/i.test(text.slice(0, 1500))) return { ok: false, status, reason: "unreadable_content" };
    return { ok: true, text: text.slice(0, 24000), status: targetStatus };
  } catch {
    return { ok: false, reason: abort.signal.aborted ? "timeout" : "upstream_error" };
  } finally { clearTimeout(timer); }
}
