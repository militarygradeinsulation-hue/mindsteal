/**
 * Source Authentication and Chain of Evidence.
 *
 * Two problems this guards against: (1) several syndicated or copied documents being counted
 * as independent corroboration of the same claim, and (2) a cited excerpt that cannot actually
 * be traced back to its source's saved text. Both checks are deterministic text comparisons —
 * never a claim about who is lying.
 */
import type { EvidenceRecord, SourceDocument } from "../types";
import type { Claim } from "../model";

export interface IndependenceGroup {
  sourceIds: string[];
  independent: boolean;
}

export interface ChainVerification {
  evidenceId: string;
  sourceId: string;
  sourceFound: boolean;
  excerptTraceable: boolean;
  capturedAt: string;
  sourceDate: string | null;
}

export interface IndependenceAssessment {
  claimKey: string;
  evidenceCount: number;
  distinctIndependentSources: number;
  corroborationIsIndependent: boolean;
  groups: IndependenceGroup[];
}

/** Near-duplicate threshold: this much word overlap between two documents is treated as one syndicated source, not two. */
export const SIMILARITY_THRESHOLD = 0.6;

function wordSet(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2),
  );
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const w of a) if (b.has(w)) shared += 1;
  return shared / (a.size + b.size - shared);
}

/** Clusters sources whose text overlaps enough to be the same underlying document republished. Order-independent. */
export function groupIndependentSources(sources: SourceDocument[]): IndependenceGroup[] {
  const sets = sources.map((s) => wordSet(s.text ?? ""));
  const parent = sources.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const union = (i: number, j: number) => {
    const ri = find(i),
      rj = find(j);
    if (ri !== rj) parent[ri] = rj;
  };
  for (let i = 0; i < sources.length; i++) {
    for (let j = i + 1; j < sources.length; j++) {
      if (jaccard(sets[i], sets[j]) >= SIMILARITY_THRESHOLD) union(i, j);
    }
  }
  const clusters = new Map<number, string[]>();
  sources.forEach((s, i) => {
    const root = find(i);
    clusters.set(root, [...(clusters.get(root) ?? []), s.id]);
  });
  return [...clusters.values()].map((sourceIds) => ({
    sourceIds,
    independent: sourceIds.length === 1,
  }));
}

/** An excerpt is only traceable if it survives as a substring of the source's own saved text. */
export function verifyChain(
  evidence: EvidenceRecord,
  sources: SourceDocument[],
): ChainVerification {
  const source = sources.find((s) => s.id === evidence.sourceId);
  const excerpt = evidence.rawExcerpt?.trim().toLowerCase() ?? "";
  const excerptTraceable =
    !!source && !!excerpt && !!source.text && source.text.toLowerCase().includes(excerpt);
  return {
    evidenceId: evidence.id,
    sourceId: evidence.sourceId,
    sourceFound: !!source,
    excerptTraceable,
    capturedAt: evidence.date,
    sourceDate: source?.date ?? null,
  };
}

/**
 * Corroboration is only independent if the claim's supporting evidence spans more than one
 * independence group. Five records from one syndicated article are one witness, not five.
 */
export function assessClaimIndependence(
  claim: Claim,
  sources: SourceDocument[],
): IndependenceAssessment {
  const groups = groupIndependentSources(sources);
  const groupOf = new Map<string, number>();
  groups.forEach((g, i) => g.sourceIds.forEach((id) => groupOf.set(id, i)));
  const citedGroupIndexes = new Set(
    claim.evidence.map((e) => groupOf.get(e.sourceId)).filter((i): i is number => i !== undefined),
  );
  return {
    claimKey: claim.key,
    evidenceCount: claim.evidence.length,
    distinctIndependentSources: citedGroupIndexes.size,
    corroborationIsIndependent: citedGroupIndexes.size > 1,
    groups: groups.filter((_, i) => citedGroupIndexes.has(i)),
  };
}
