/**
 * Remove script/style payloads before formatting. Some readers flatten scripts
 * into transcript prose without HTML tags. Keep only the passage before that
 * payload rather than risk presenting configuration data as evidence.
 */
export function stripPageCode(input: string): string {
  const text = input
    .replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ");
  const marker = /(?:\(?function\s+ytBootstrapConfig\b|\bytcfg\s*\.\s*set\s*\(|\b(?:var|let|const)\s+(?:ytInitialPlayerResponse|ytInitialData)\b|\bwindow\s*\.\s*(?:ytplayer|ytInitialData|ytInitialPlayerResponse|__INITIAL_STATE__|__NEXT_DATA__)\b|["'](?:CLIENT_CANARY_STATE|INNERTUBE_API_KEY|EXPERIMENT_FLAGS)["']\s*:|<(?:script|style)\b)/i;
  const index = text.search(marker);
  return index < 0 ? text : text.slice(0, index).trimEnd();
}

/**
 * Presentation-only formatting for scraped research evidence.
 *
 * The saved rawExcerpt and the evidence model remain unchanged. Search
 * providers return Markdown containing full image URLs, tracking parameters,
 * nested links and navigation controls. Such URLs can be thousands of
 * characters long and cause Chromium print-to-PDF layout overflow.
 *
 * Render bounded, readable excerpts with the original source link. Raw source
 * data stays saved for research but is never printed in the report.
 */
export function readableReportEvidence(input: string): string {
  if (!input) return "";
  const clean = stripPageCode(input)
    .replace(/\r\n?/g, "\n")
    // Drop Markdown image embeddings: their URLs are not readable evidence.
    .replace(/!\[[^\]\n]*\]\((?:[^)]{1,20000})\)/g, "")
    // Preserve link labels while hiding long link destinations.
    .replace(/\[([^\]\n]{1,260})\]\(\s*(?:https?:\/\/|www\.)[^)\n]{0,20000}\)/gi, "$1")
    // Remove standalone URLs, including legacy escaped URL artifacts.
    .replace(/(?:https?:\/\/|https?:"%|www\.)[^\s<>“”"']+/gi, "")
    // Some scraper output contains bare tracking query strings.
    .replace(/\b(?:utm_(?:source|medium|campaign|content|term)|fbclid|gclid)=[^\s)]+/gi, "")
    .replace(/<[^>\n]{1,150}>/g, " ")
    .replace(/&(?:nbsp|amp|quot|lt|gt);/gi, match =>
      ({ "&nbsp;": " ", "&amp;": "&", "&quot;": "\"", "&lt;": "<", "&gt;": ">" } as Record<string, string>)[match.toLowerCase()] || " ")
    .replace(/\\([*_[\]#])/g, "$1")
    .replace(/\[[^\]]{0,5}\]\(\s*\)/g, "")
    .replace(/[\t ]+/g, " ")
    .replace(/[ \t]*\n[ \t]*/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const bounded = clean.length > 900 ? clean.slice(0, clean.lastIndexOf(" ", 900) > 540 ? clean.lastIndexOf(" ", 900) : 900).trimEnd() + "…" : clean;
  return bounded || "This record contains embedded links or navigation rather than a readable statement. Open the original source to inspect it.";
}

/** A short on-screen indicator, never a replacement for original evidence. */
export function readableReportIndicator(input: string, maxLength = 460): string {
  const text = readableReportEvidence(input).replace(/\s+/g, " ").trim();
  if (text.length <= maxLength) return text;
  const cut = text.lastIndexOf(" ", maxLength);
  return text.slice(0, cut >= Math.max(25, maxLength * 0.6) ? cut : maxLength).trimEnd() + "…";
}
