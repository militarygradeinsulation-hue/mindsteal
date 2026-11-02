/**
 * Context and Change Detection.
 *
 * Compares the same spectrum signal (model.ts's SPECTRUM_DEFS) across different source
 * contexts (LinkedIn post vs. meeting transcript vs. article) or across two evidence groups
 * from different time windows. A divergence is reported with alternative explanations —
 * audience-specific framing, a coinciding role change, or a genuine shift — never asserted
 * as a permanent change in the person. Pair with timeline.ts to check whether a divergence
 * lines up with a recorded role/company transition before weighing "genuine shift" heavily.
 */
import type { EvidenceRecord } from "../types";
import { SPECTRUM_DEFS } from "../model";

export interface GroupPosition {
  label: string;
  position: number;
  evidenceCount: number;
}

export interface ContextDivergence {
  key: string;
  groupA: string;
  groupB: string;
  positionA: number;
  positionB: number;
  delta: number;
  alternativeExplanations: string[];
}

/** Position delta smaller than this many points is treated as noise, not a detected divergence. */
export const MIN_DIVERGENCE = 15;
/** A group with fewer records than this is too thin to compare reliably. */
export const MIN_GROUP_SIZE = 2;

const ALTERNATIVE_EXPLANATIONS = [
  "Audience-specific framing for that context, not a change in the person.",
  "A role or responsibility change coincided with this period — check timeline.ts for a matching transition before assuming a genuine shift.",
  "A real shift in approach that should be weighed against the most recent evidence.",
  "Too few records in one group for the position to be fully reliable.",
];

const mass = (ev: EvidenceRecord[]) =>
  ev.reduce((s, e) => s + e.weight * e.sourceReliability * e.recencyWeight, 0);

function position(ev: EvidenceRecord[], leftKey: string, rightKey: string): number {
  const left = mass(ev.filter((e) => e.signals.includes(leftKey)));
  const right = mass(ev.filter((e) => e.signals.includes(rightKey)));
  return left + right === 0 ? 50 : Math.round((right / (left + right)) * 100);
}

export function groupPositionsBySourceType(
  ev: EvidenceRecord[],
  leftKey: string,
  rightKey: string,
): GroupPosition[] {
  const byType = new Map<string, EvidenceRecord[]>();
  for (const e of ev) byType.set(e.sourceType, [...(byType.get(e.sourceType) ?? []), e]);
  return [...byType.entries()].map(([label, records]) => ({
    label,
    position: position(records, leftKey, rightKey),
    evidenceCount: records.length,
  }));
}

/** Generic comparator: works for two source-type groups, two time windows, or any two evidence subsets. */
export function compareEvidenceGroups(
  a: EvidenceRecord[],
  b: EvidenceRecord[],
  labelA: string,
  labelB: string,
  defs: { key: string; leftKey: string; rightKey: string }[] = SPECTRUM_DEFS,
): ContextDivergence[] {
  if (a.length < MIN_GROUP_SIZE || b.length < MIN_GROUP_SIZE) return [];
  return defs.flatMap((d) => {
    const positionA = position(a, d.leftKey, d.rightKey);
    const positionB = position(b, d.leftKey, d.rightKey);
    const delta = Math.round((positionB - positionA) * 10) / 10;
    return Math.abs(delta) >= MIN_DIVERGENCE
      ? [
          {
            key: d.key,
            groupA: labelA,
            groupB: labelB,
            positionA,
            positionB,
            delta,
            alternativeExplanations: [...ALTERNATIVE_EXPLANATIONS],
          },
        ]
      : [];
  });
}

/** Compares each source-type's position against the overall position across all evidence. */
export function detectContextDivergence(
  ev: EvidenceRecord[],
  defs: { key: string; leftKey: string; rightKey: string }[] = SPECTRUM_DEFS,
): ContextDivergence[] {
  const byType = new Map<string, EvidenceRecord[]>();
  for (const e of ev) byType.set(e.sourceType, [...(byType.get(e.sourceType) ?? []), e]);
  return [...byType.entries()].flatMap(([sourceType, records]) =>
    records.length < MIN_GROUP_SIZE
      ? []
      : compareEvidenceGroups(ev, records, "overall", sourceType, defs),
  );
}
