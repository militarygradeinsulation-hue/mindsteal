/** Shared, non-secret constants and parsers for the account-only Mind Code. */
export const SIGNAL_CAPTURE_MARKER = "mindprint.signal-capture";
export const PRIVATE_MIND_CODE_PREFIX = "MIND1.";
export const PRIVATE_MIND_CODE_DAYS = 30;
export type SignalMode = "public_lookup" | "provided_text";
export const DAILY_SIGNAL_LOOKUPS = 3;
export const DAILY_SIGNAL_TEXT_PREVIEWS = 12;
export type PrivateMindAccess = { owner: string; digest: string; expiresAt: string };

export function parsePrivateMindCode(value: string): { key: string; nonce: string } | null {
  const match = /^MIND1\.([a-f0-9]{32})\.([a-f0-9]{64})$/.exec(value.trim());
  return match ? {key:match[1],nonce:match[2]} : null;
}

export function signalHandoff(hash: string): string | null {
  if (!hash.startsWith("#brain-code-registration&profile=")) return null;
  try {
    const value = decodeURIComponent(hash.slice("#brain-code-registration&profile=".length));
    // Never treat a handoff as authorization. Only valid profile URLs reach the input.
    const url = new URL(value);
    if (url.protocol !== "https:" || !["linkedin.com","www.linkedin.com"].includes(url.hostname.toLowerCase()) ||
        url.username || url.password || url.port || !/^\/in\/[a-z0-9][a-z0-9._-]{2,100}\/?$/i.test(url.pathname)) return null;
    return "https://www.linkedin.com" + url.pathname.replace(/\/$/,"");
  } catch { return null; }
}

export function signalLeadNotes(consent: boolean) {
  return "Signal Capture · verified email · Follow-up consent: " +
    (consent ? "YES — optional Aetheris follow-up requested." : "NO — transactional service communication only.");
}

export function signalConsentFromNotes(notes: string | null | undefined): boolean | null {
  if (!notes?.startsWith("Signal Capture · verified email · Follow-up consent: ")) return null;
  return notes.startsWith("Signal Capture · verified email · Follow-up consent: YES");
}

/** New capture entry is explicitly untracked unless a separate tracking choice
 * is made. Never persist email, code, or report data for this marker. */
export function markSignalCapture() {
  try { sessionStorage.setItem(SIGNAL_CAPTURE_MARKER,"1"); } catch { /* no storage required */ }
}
export function isSignalCapture() {
  if (typeof window === "undefined") return false;
  if (new URLSearchParams(window.location.search).get("signal_capture") === "1") return true;
  try { return sessionStorage.getItem(SIGNAL_CAPTURE_MARKER) === "1"; } catch { return false; }
}
