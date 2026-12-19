/** Anonymous interest events from public pages. Shared by the tracker and the
 * /api/public/track handler so both enforce the same small, fixed shape. */
export const SITE_EVENTS = ["view", "click", "qualify", "lead", "engaged"] as const;
export type SiteEvent = (typeof SITE_EVENTS)[number];
export type SiteEventInput = { visitor: string; session: string; event: SiteEvent; path: string; label?: string; referrer?: string; campaign?: string };

const id = (v: unknown, min: number) => typeof v === "string" && new RegExp(`^[a-z0-9]{${min},32}$`).test(v) ? v : null;
const clip = (v: unknown, n: number) => typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n) : "";

/** Paths only: never a query string, token or fragment. Report tokens are
 * collapsed so a shared link never lands in analytics. */
export function safePath(raw: unknown): string {
  const p = clip(raw, 300).split(/[?#]/)[0] || "/";
  return p.replace(/^\/(shared-intel|reports|brief|ask-report|embed)\/[^/]+/, "/$1/:token").slice(0, 200);
}

export function referrerHost(raw: unknown, ownHost = ""): string {
  try { const h = new URL(clip(raw, 500)).hostname.toLowerCase(); return h && h !== ownHost ? h.slice(0, 120) : ""; } catch { return ""; }
}

export function parseSiteEvent(body: unknown): SiteEventInput | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  const visitor = id(b.visitor, 12), session = id(b.session, 8);
  const event = SITE_EVENTS.find(e => e === b.event);
  if (!visitor || !session || !event) return null;
  return { visitor, session, event, path: safePath(b.path), label: clip(b.label, 160), referrer: clip(b.referrer, 500), campaign: clip(b.campaign, 120) };
}
