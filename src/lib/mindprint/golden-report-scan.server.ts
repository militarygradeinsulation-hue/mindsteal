import { getGateUser, isSiteUnlocked } from "../gate.server";

type Json = Record<string, unknown>;

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function config() {
  const url = process.env["SUPABASE_URL"]?.replace(/\/$/, "");
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"] || process.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
  const runner = process.env["LOVABLE_API_KEY"];
  if (!url || !key || !runner) throw new Error("Golden Report scanner is not configured.");
  return { url, key, runner };
}

async function edge(path: string, init: RequestInit) {
  const { url, key, runner } = config();
  return fetch(`${url}/functions/v1/forensic-scan-all${path}`, {
    ...init,
    headers: {
      apikey: key,
      "content-type": "application/json",
      "x-mindprint-golden-runner": runner,
      ...(init.headers || {}),
    },
  });
}

export async function handleGoldenReportScan(request: Request): Promise<Response> {
  if (!(await isSiteUnlocked())) return response({ error: "Enter the Mindprint access code first." }, 401);
  let body: Json;
  try { body = await request.json() as Json; } catch { return response({ error: "Invalid request." }, 400); }
  const action = typeof body.action === "string" ? body.action : "";

  if (action === "start") {
    if ((await getGateUser()) !== "owner") return response({ error: "Only the workspace owner can start company scans." }, 403);
    const url = typeof body.url === "string" ? body.url.trim() : "";
    const company = typeof body.company === "string" ? body.company.trim() : "";
    if (!url) return response({ error: "Company website is required." }, 400);
    const r = await edge("", { method: "POST", body: JSON.stringify({ url, company: company || undefined }) });
    const text = await r.text();
    let payload: unknown; try { payload = JSON.parse(text); } catch { payload = { error: text || "Scanner returned an invalid response." }; }
    return response(payload, r.status);
  }

  if (action === "status") {
    const scanId = typeof body.scanId === "string" ? body.scanId.trim() : "";
    if (!/^[0-9a-f-]{20,80}$/i.test(scanId)) return response({ error: "Invalid scan id." }, 400);
    const r = await edge(`?id=${encodeURIComponent(scanId)}`, { method: "GET" });
    const text = await r.text();
    let payload: unknown; try { payload = JSON.parse(text); } catch { payload = { error: text || "Scanner returned an invalid response." }; }
    return response(payload, r.status);
  }

  return response({ error: "Unknown action." }, 400);
}
