// Triangulation layer: groups evidence records by claimKey across all sources,
// then scores each claim using the existing SCORING model (cross-source agreement,
// repetition, contradiction penalty) and assigns an inference tier.
//
// Output feeds the dossier UI: every claim gets a confidence badge, a
// corroboration count, and a conflict count so the user can see not just *where*
// a source came from, but *how sure* we are about the claim itself.

import type { EvidenceRecord } from "../types";
import { scoreClaim, confidenceLabel, type ConfidenceBreakdown, type ConfidenceLabel } from "../scoring";

export interface TriangulatedClaim {
  claimKey: string;
  representativeExcerpt: string;
  supporting: EvidenceRecord[];
  contradicting: EvidenceRecord[];
  breakdown: ConfidenceBreakdown;
  tier: ConfidenceLabel;
  sourceUrls: string[];
}

/** Group evidence by claimKey, then score each group. Records without a
 * claimKey are treated as singleton claims (no triangulation possible). */
export function triangulate(evidence: EvidenceRecord[]): TriangulatedClaim[] {
  const byKey = new Map<string, EvidenceRecord[]>();
  const orphans: EvidenceRecord[] = [];

  for (const e of evidence) {
    if (!e.claimKey) { orphans.push(e); continue; }
    const group = byKey.get(e.claimKey) ?? [];
    group.push(e);
    byKey.set(e.claimKey, group);
  }

  const claims: TriangulatedClaim[] = [];

  for (const [claimKey, group] of byKey) {
    // Heuristic: if any record in the group contains negation words, treat it
    // as potentially contradicting the others rather than supporting.
    const negation = /\b(not|never|no|didn't|doesn't|isn't|won't|cannot|can't|refus|reject|deny)\b/i;
    const supporting = group.filter((e) => !negation.test(e.rawExcerpt));
    const contradicting = group.filter((e) => negation.test(e.rawExcerpt));

    // If everything is negation, flip: the last record is the claim, rest contradict.
    const support = supporting.length ? supporting : group.slice(0, -1);
    const contra = contradicting.length ? contradicting : supporting.length ? [] : group.slice(-1);

    const breakdown = scoreClaim(support, contra);
    const tier = confidenceLabel(breakdown.score);
    const representative = support[0] ?? group[0];

    claims.push({
      claimKey,
      representativeExcerpt: representative.rawExcerpt,
      supporting: support,
      contradicting: contra,
      breakdown,
      tier,
      sourceUrls: [...new Set(group.map((g) => g.sourceUrl).filter(Boolean))] as string[],
    });
  }

  // Orphans: no claimKey, score as individual claims with no cross-source boost.
  for (const e of orphans) {
    const breakdown = scoreClaim([e]);
    claims.push({
      claimKey: e.id,
      representativeExcerpt: e.rawExcerpt,
      supporting: [e],
      contradicting: [],
      breakdown,
      tier: breakdown.label,
      sourceUrls: e.sourceUrl ? [e.sourceUrl] : [],
    });
  }

  return claims.sort((a, b) => b.breakdown.score - a.breakdown.score);
}

/** Roll up a triangulated claim set into dossier-level stats. */
export function claimStats(claims: TriangulatedClaim[]) {
  const total = claims.length;
  const byTier: Record<ConfidenceLabel, number> = { Emerging: 0, Moderate: 0, Strong: 0, "Very Strong": 0 };
  let avgConfidence = 0;
  let totalCorroboration = 0;
  let totalConflicts = 0;

  for (const c of claims) {
    byTier[c.tier] += 1;
    avgConfidence += c.breakdown.score;
    totalCorroboration += c.supporting.length;
    totalConflicts += c.contradicting.length;
  }

  return {
    total,
    byTier,
    avgConfidence: total ? Math.round(avgConfidence / total) : 0,
    totalCorroboration,
    totalConflicts,
  };
}
