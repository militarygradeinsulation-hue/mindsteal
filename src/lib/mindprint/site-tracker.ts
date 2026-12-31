import {isSignalCapture,markSignalCapture} from "./signal-capture";
import type { SiteEvent } from "./site-events";

const rand = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => (b % 36).toString(36)).join("");
function stored(store: () => Storage, key: string, n: number) {
  try { const s = store(); let v = s.getItem(key); if (!v || !/^[a-z0-9]+$/.test(v)) { v = rand(n); s.setItem(key, v); } return v; }
  catch { return rand(n); }
}
let ids: { visitor: string; session: string } | null = null;
export function siteVisitor() {
  if (typeof window === "undefined" || isSignalCapture()) return null;
  return ids ??= { visitor: stored(() => localStorage, "mp.visitor", 20), session: stored(() => sessionStorage, "mp.session", 12) };
}

/** Fire-and-forget interest event. Never blocks navigation or throws. */
export function track(event: SiteEvent, label = "") {
  const v = siteVisitor(); if (!v) return;
  const params = new URLSearchParams(location.search);
  const campaign = [params.get("utm_source"), params.get("utm_campaign")].filter(Boolean).join(" / ");
  const body = JSON.stringify({ ...v, event, label: label.slice(0, 160), path: location.pathname, referrer: document.referrer, campaign });
  try {
    if (navigator.sendBeacon?.("/api/public/track", new Blob([body], { type: "application/json" }))) return;
  } catch { /* fall through */ }
  void fetch("/api/public/track", { method: "POST", body, keepalive: true, headers: { "content-type": "application/json" } }).catch(() => undefined);
}

const INTEREST = /^\/(examples|golden-preview|how-it-works|methodology|purchase-info|brain-report|shared-intel)\b/;
/** Page view, engaged time and clicks on links and buttons that show interest. */
export function startSiteTracking(): () => void {
  if (typeof window === "undefined") return () => undefined;
  if(isSignalCapture()){markSignalCapture();return ()=>undefined;}
  track("view", document.title.slice(0, 160));
  const started = Date.now(); let engaged = false;
  const onScroll = () => { if (!engaged && Date.now() - started > 20000 && scrollY > innerHeight) { engaged = true; track("engaged", "20s + scrolled"); } };
  const onClick = (e: MouseEvent) => {
    const el = (e.target as Element | null)?.closest?.("a,button,[data-track]") as HTMLElement | null;
    if (!el) return;
    const tagged = el.dataset.track;
    const href = el.getAttribute("href") ?? "";
    const text = (el.getAttribute("aria-label") || el.innerText || "").replace(/\s+/g, " ").trim().slice(0, 120);
    if (tagged) track("click", tagged);
    else if (/^(mailto:|tel:)/.test(href)) track("click", href.split(":")[0] + " · " + text);
    else if (href.startsWith("#") || INTEREST.test(href) || /linkedin\.com|aetheris\.technology|calendly|stripe/.test(href)) track("click", text || href.slice(0, 120));
    else if (el.tagName === "BUTTON" && /demo|qualif|report|brain|code|reveal|unlock|buy|package|contact/i.test(text)) track("click", text);
  };
  addEventListener("scroll", onScroll, { passive: true });
  document.addEventListener("click", onClick, { capture: true });
  return () => { removeEventListener("scroll", onScroll); document.removeEventListener("click", onClick, { capture: true }); };
}
