/** Build one canonical URL for any saved Intel share. */
export function sharedReportUrl(origin: string, token: string): string {
  const url = new URL("/shared-intel/" + encodeURIComponent(token), origin);
  return url.toString();
}

/** Clipboard permissions vary in installed apps, especially on iOS.
 * Never report success if writeText and the legacy fallback both fail.
 * The visible read-only text field remains the ultimate manual fallback.
 */
export async function copyReportLink(url: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try { await navigator.clipboard.writeText(url); return true; }
    catch { /* Denied clipboard access is common in PWA / insecure contexts. */ }
  }
  if (typeof document === "undefined") return false;
  const textarea = document.createElement("textarea");
  textarea.value = url;
  textarea.readOnly = true;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  textarea.style.left = "-9999px";
  document.body.appendChild(textarea);
  try {
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, url.length);
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    textarea.remove();
  }
}
