import { parseSiteEvent, referrerHost } from "./site-events";
import { getGateUser } from "../gate.server";

const ok = () => new Response(null, { status: 204 });

/** Public beacon. Accepts only same-site posts, never stores the IP address,
 * and skips the workspace owner so their own visits do not count as interest. */
export async function handleTrack(request: Request): Promise<Response> {
  const origin = request.headers.get("origin");
  const host = new URL(request.url).host;
  const addressed = [host, request.headers.get("x-forwarded-host")?.split(",")[0]?.trim(), request.headers.get("host")].filter(Boolean) as string[];
  try { if (!origin || !addressed.includes(new URL(origin).host)) return new Response(null, { status: 403 }); }
  catch { return new Response(null, { status: 403 }); }
  const text = await request.text().catch(() => "");
  if (text.length > 4000) return new Response(null, { status: 413 });
  let body: unknown; try { body = JSON.parse(text); } catch { return new Response(null, { status: 400 }); }
  const e = parseSiteEvent(body);
  if (!e) return new Response(null, { status: 400 });
  if (await getGateUser().catch(() => null)) return ok();
  const ua = request.headers.get("user-agent") ?? "";
  if (/bot|crawl|spider|preview|headless|lighthouse/i.test(ua)) return ok();
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const country = (request.headers.get("cf-ipcountry") ?? "").toUpperCase();
  await supabaseAdmin.from("mindprint_site_events" as never).insert({
    visitor: e.visitor, session: e.session, event: e.event, path: e.path, label: e.label ?? "",
    referrer_host: referrerHost(e.referrer, new URL(request.url).hostname), campaign: e.campaign ?? "",
    country: /^[A-Z]{2}$/.test(country) && country !== "XX" ? country : "",
    device: /mobi|android|iphone/i.test(ua) ? "mobile" : "desktop",
  } as never);
  return ok();
}
