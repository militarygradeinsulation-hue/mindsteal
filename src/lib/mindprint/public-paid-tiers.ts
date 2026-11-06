import type { PublicExpandedMindprint } from "./public-expanded-intelligence";
import { escapeHtml } from "./public-report";

export type PaidMindprintTier = "full" | "intel";
export const PAID_MINDPRINT_PRICES: Record<PaidMindprintTier, number> = { full: 4900, intel: 9900 };
export const LEGACY_MINDPRINT_PRICE_CENTS = 2000;
const BUNDLE_PREFIX = "MINDPRINT_PAID_V2:";
export function paidTierLabel(tier: PaidMindprintTier) {
  return tier === "intel" ? "Intel" : "Full";
}
export function paidTierPrice(tier: PaidMindprintTier): number { return PAID_MINDPRINT_PRICES[tier]; }
export function tierForPaidStripeSession(metadataTier: string | undefined, amount: number | undefined): PaidMindprintTier | "legacy" | null {
  if (metadataTier === "intel" && amount === PAID_MINDPRINT_PRICES.intel) return "intel";
  if (metadataTier === "full" && amount === PAID_MINDPRINT_PRICES.full) return "full";
  if (!metadataTier && amount === LEGACY_MINDPRINT_PRICE_CENTS) return "legacy";
  return null;
}
const esc = (s: unknown) => escapeHtml(String(s ?? ""));
function sourceList(items: { label: string; finding: string; citations: { source: string; excerpt: string; sourceUrl?: string }[] }[], title: string) {
  if (!items.length) return "";
  return "<section><h2>" + esc(title) + "</h2>" + items.slice(0, 8).map(item =>
    "<article style='margin:14px 0;padding:12px;border:1px solid #584235'><h3>" + esc(item.label) + "</h3><p>" +
    esc(item.finding) + "</p>" + item.citations.slice(0, 3).map(c =>
    "<blockquote style='margin:8px 0;border-left:2px solid #c88955;padding-left:12px'>" +
    esc(c.excerpt) + "<p style='font-size:12px'>" + (c.sourceUrl?.startsWith("https://")
      ? "<a href='" + esc(c.sourceUrl) + "' rel='noreferrer'>" + esc(c.source) + "</a>" : esc(c.source)) +
    "</p></blockquote>").join("") + "</article>").join("") + "</section>";
}
/** Only precomputed evidence-based intelligence; not extra invented conclusions or purchased AI calls. */
export function renderIntelAppendix(intel: PublicExpandedMindprint): string {
  const theme = (items: { label: string; finding: string; citations: { source: string; excerpt: string; sourceUrl?: string }[] }[], heading: string) => sourceList(items, heading);
  const samples = intel.observedSamples.slice(0, 12).map(x =>
    "<li style='margin:10px 0'><strong>" + esc(x.category) + "</strong><p>" + esc(x.excerpt) + "</p>" +
    (x.sourceUrl?.startsWith("https://") ? "<a href='" + esc(x.sourceUrl) + "' rel='noreferrer'>" + esc(x.source) + "</a>" : esc(x.source)) +
    "</li>").join("");
  return "<section style='margin:40px auto;max-width:800px;border-top:3px solid #c88955;padding:24px;background:#101010;color:#eee'>" +
    "<h1>Intel Edition: Evidence Connections & Decision Analysis</h1>" +
    "<p>Additional source-attributed findings and comparative themes. Overlap in source material does not prove causation or personal relationships.</p>" +
    theme(intel.thinking, "Thinking patterns") +
    theme(intel.decisions, "Decision signals") +
    theme(intel.trust, "Trust and collaboration") +
    theme(intel.leadership, "Leadership signals") +
    theme(intel.proof, "Proof preferences") +
    "<section><h2>Workplace friction to examine</h2>" +
    intel.friction.slice(0, 6).map(x => "<article><h3>" + esc(x.label) + "</h3><p>" + esc(x.why) +
    "</p><p>Possible alternative: " + esc(x.alternative) + "</p>" +
    x.citations.map(c => "<p>" + esc(c.excerpt) + " (" + esc(c.source) + ")</p>").join("") + "</article>").join("") + "</section>" +
    "<section><h2>Source excerpts for verification</h2><ol>" + samples + "</ol></section>" +
    "<section><h2>Questions for an actual business decision</h2><ol>" +
    intel.questions.map(q => "<li>" + esc(q) + "</li>").join("") +
    "</ol></section><p style='font-size:12px'>" + esc(intel.caveat) + "</p></section>";
}
export function packPaidReports(full: string, intel: string): string {
  return BUNDLE_PREFIX + JSON.stringify({ full, intel });
}
export function unpackPaidReport(saved: string, tier: PaidMindprintTier | "legacy"): string | null {
  if (!saved.startsWith(BUNDLE_PREFIX)) return tier === "legacy" ? saved : null;
  try {
    const reports = JSON.parse(saved.slice(BUNDLE_PREFIX.length)) as Record<string, unknown>;
    const content = reports[tier === "legacy" ? "full" : tier];
    return typeof content === "string" && content.length > 0 ? content : null;
  } catch { return null; }
}
