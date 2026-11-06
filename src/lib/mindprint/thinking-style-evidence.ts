import type { Model, Claim } from "./model";
import type { Mindprint, EvidenceRecord } from "./types";

/** A concise, inspectable editorial view. Never generate traits from missing sources. */
export type ThinkingStyleFinding = {
  id: string;
  group: "Thinking" | "Communication" | "Decisions" | "Trust" | "Leadership" | "Proof";
  style: string;
  why: string;
  source: string;
  sourceUrl: string;
  sourceDate: string;
  provenance: "observed" | "user_provided";
};

const tidy = (s: string) => (s || "").replace(/\s+/g, " ").trim();
function usableCitation(e: EvidenceRecord, mp: Mindprint): boolean {
  if (!e || e.observationType === "inferred" || !e.rawExcerpt?.trim() || !e.sourceName?.trim()) return false;
  if (tidy(e.rawExcerpt).length < 22) return false;
  const source = mp.sources.find(src => src.id === e.sourceId && src.observationType !== "inferred");
  if (!source || !source.text?.trim()) return false;
  return tidy(source.text).toLowerCase().includes(tidy(e.rawExcerpt).toLowerCase());
}

export function thinkingStyleFindings(mp: Mindprint, m: Model, max = 8): ThinkingStyleFinding[] {
  if (!mp.evidence.length || !mp.sources.length) return [];
  const definitions: Array<{ group: ThinkingStyleFinding["group"]; style: string; claim: Claim }> = [
    ...m.thinking.slice(0, 9).map(x => ({ group: "Thinking" as const, style: x.label, claim: x.claim })),
    ...m.spectrum.map(x => ({
      group: "Communication" as const,
      style: x.claim.label || x.left + " / " + x.right,
      claim: x.claim,
    })),
    ...m.decisionTraits.filter(x => x.basis !== "insufficient").map(x => ({
      group: "Decisions" as const, style: x.label + ": " + x.value, claim: x.claim,
    })),
    ...m.trust.map(x => ({ group: "Trust" as const, style: x.label, claim: x.claim })),
    ...m.leadership.map(x => ({ group: "Leadership" as const, style: x.label, claim: x.claim })),
    ...m.proof.map(x => ({ group: "Proof" as const, style: x.label, claim: x.claim })),
  ];
  const output: ThinkingStyleFinding[] = [];
  const used = new Set<string>();
  const counts = new Map<string, number>();

  // Prioritize thinking, then give other observable categories a chance.
  // A repeated quote cannot fill the whole report with slightly different labels.
  for (const item of definitions) {
    if (output.length >= max) break;
    if ((counts.get(item.group) ?? 0) >= (item.group === "Thinking" ? 4 : 2)) continue;
    const source = item.claim.evidence
      .filter(e => usableCitation(e, mp))
      .find(e => !used.has(e.sourceId + "|" + tidy(e.rawExcerpt).toLowerCase()));
    if (!source) continue;
    used.add(source.sourceId + "|" + tidy(source.rawExcerpt).toLowerCase());
    counts.set(item.group, (counts.get(item.group) ?? 0) + 1);
    output.push({
      id: item.group + ":" + item.claim.key,
      group: item.group,
      style: item.style,
      why: tidy(source.rawExcerpt).slice(0, 600),
      source: source.sourceName,
      sourceUrl: /^https?:\/\//i.test(source.sourceUrl ?? "") ? (source.sourceUrl ?? "") : "",
      sourceDate: source.date?.slice(0, 10) || "",
      provenance: source.observationType === "user_provided" ? "user_provided" : "observed",
    });
  }
  return output;
}
