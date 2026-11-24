import type { Mindprint } from "./types";
import { buildQuickMindmap } from "./embed-mindmap";

/** A self-contained HTML preview of an existing saved Mindprint.
 * Deliberately exports only the six brief evidence-backed summaries, never source
 * transcripts, personal notes, dossier details, or private vault identifiers.
 */
export function buildPortableMindprintHtml(mp: Mindprint): string {
  const data = buildQuickMindmap(mp, false);
  const escape = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char] ?? char);
  const heading = escape(data.name || "Mindprint profile");
  const subtitle = [data.role, data.company].filter(Boolean).map(escape).join(" · ");
  const nodes = data.nodes.filter((item) => item.evidenceCount > 0).map((item) => `
    <section class="mindprint-lens"><h3>${escape(item.label)}</h3>
      <p>${escape(item.detail)}</p>
      <small>${item.evidenceCount ? `${item.evidenceCount} evidence record(s)` : "Evidence gap — not established"}</small>
    </section>`).join("");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>${heading} · Quick Mindprint</title>
<style>
:root{color-scheme:dark}*{box-sizing:border-box}body{margin:0;background:#090909;color:#f3ede7;font:15px/1.55 system-ui,-apple-system,Segoe UI,sans-serif}
.mindprint-card{max-width:850px;margin:0 auto;padding:clamp(20px,5vw,42px)}
.mindprint-brand{color:#d5915f;font-size:11px;letter-spacing:.2em;text-transform:uppercase}
h1{font-size:clamp(25px,5vw,38px);line-height:1.15;font-weight:550;margin:12px 0 5px}
.mindprint-sub{color:#bfb7b0;margin:0 0 20px}.mindprint-stats{display:flex;flex-wrap:wrap;gap:10px;margin:18px 0 25px}
.mindprint-stats span{border:1px solid #5b4439;border-radius:6px;padding:8px 12px;color:#e3c9b8;font-size:12px}
.mindprint-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:12px}
.mindprint-lens{border:1px solid #4c3326;border-radius:9px;padding:16px;background:#151210;overflow-wrap:anywhere}
.mindprint-lens h3{color:#df9b69;font-size:14px;margin:0 0 9px}.mindprint-lens p{margin:0 0 10px}
.mindprint-lens small,.mindprint-note{color:#b7aaa1;font-size:12px}.mindprint-note{margin-top:22px}
</style></head><body><main class="mindprint-card" aria-label="Quick Mindprint">
<div class="mindprint-brand">MINDPRINT / AETHERIS · QUICK REPORT</div>
<h1>${heading}</h1><p class="mindprint-sub">${subtitle}</p>
<div class="mindprint-stats"><span>Confidence: ${escape(data.confidence)}</span><span>${data.signals} evidence signals</span><span>${data.sources} sources</span></div>
<div class="mindprint-grid">${nodes}</div>
<p class="mindprint-note">Interpretations based on available professional communication evidence. Not a psychological assessment, diagnosis, or measure of ability. Limited evidence remains unknown. Do not use as the sole basis for employment or other significant decisions.</p>
</main></body></html>`;
}
