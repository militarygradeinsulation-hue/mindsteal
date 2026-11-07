import type { LeakReasoningItem } from "./leak-reasoning";

export type LeakView = "all" | "overlap" | "gaps";
export function selectLeakIssues(items: LeakReasoningItem[], view: LeakView) {
  return items.filter(item => view === "all" || (view === "overlap"
    ? item.evidence.length > 0 : item.verificationGaps.length > 0));
}
export function leakIssueCounts(items: LeakReasoningItem[]) {
  return { all: items.length, overlap: selectLeakIssues(items, "overlap").length, gaps: selectLeakIssues(items, "gaps").length };
}
export function resolveLeakSelection(items: LeakReasoningItem[], selected: string | null) {
  return items.find(item => item.id === selected) ?? items[0] ?? null;
}
export function leakEntities(item: LeakReasoningItem) {
  // Literal intersections only. These are shared terms, not inferred named entities or affiliations.
  return [...new Set(item.evidence.flatMap(e => e.sharedTerms))].sort();
}
export function issueDisplayTitle(item: LeakReasoningItem) {
  if (item.recordKind !== "page_excerpt") return item.issue;
  const text = item.documentedFinding.replace(/\[Page \d+\]/gi, "").trim();
  const heading = text.split(/(?<=[.!?])\s/)[0]?.slice(0, 110).trim();
  return heading || "Imported source text · finding not extracted";
}