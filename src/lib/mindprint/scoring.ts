// Weighted evidence scoring. All constants live here so the model can be tuned
// (or replaced by an AI scoring service) without touching the UI.
//
// contribution = baseWeight * sourceReliability * recency * repetition * crossSourceAgreement
// confidence   = clamp(saturate(sum) - contradictionPenalty, 0, 100)
//
// These are model-confidence numbers, not scientific measurements.

import type { EvidenceRecord, ObservationType, SourceType } from "./types";

export const SCORING = {
  observationMultiplier: { observed: 1, user_provided: 0.8, inferred: 0.5 } as Record<ObservationType, number>,
  sourceReliability: {
    linkedin_connector: 0.95, linkedin_manual: 0.8, linkedin_post: 0.9, profile_export: 0.9,
    company_bio: 0.7, website: 0.7, podcast_transcript: 0.85, article: 0.8, video_transcript: 0.85,
    x_post: 0.65, meeting_notes: 0.6, meeting_transcript: 0.9, enrichment: 0.55,
  } as Record<SourceType, number>,
  recencyHalfLifeDays: 365,
  recencyFloor: 0.25,
  repetitionLogBase: 2,
  crossSourceBonusPerType: 0.12,
  crossSourceMax: 1.5,
  saturationK: 7,
  contradictionPenaltyPerRecord: 6,
  contradictionPenaltyMax: 30,
  minEvidenceForStrong: 4,
  thresholds: { emerging: 0, moderate: 40, strong: 62, veryStrong: 80 },
  now: () => Date.now(),
};

export type ConfidenceLabel = "Emerging" | "Moderate" | "Strong" | "Very Strong";

export const clamp = (n: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n));

export function recencyWeight(dateIso: string): number {
  const timestamp = new Date(dateIso).getTime();
  if (!Number.isFinite(timestamp)) return 0.5; // No publication date: neutral, never pretend it is fresh.
  const days = Math.max(0, (SCORING.now() - timestamp) / 86400000);
  const w = Math.pow(0.5, days / SCORING.recencyHalfLifeDays);
  return Math.max(SCORING.recencyFloor, Number(w.toFixed(3)));
}

export function recordContribution(e: EvidenceRecord): number {
  return e.weight * e.sourceReliability * e.recencyWeight * SCORING.observationMultiplier[e.observationType];
}

export interface ConfidenceBreakdown {
  score: number;
  label: ConfidenceLabel;
  evidenceCount: number;
  sourceBreadth: number;
  repetition: number;
  crossSource: number;
  recency: number;
  volume: number;
  contradictionPenalty: number;
}

export function confidenceLabel(score: number): ConfidenceLabel {
  const t = SCORING.thresholds;
  if (score >= t.veryStrong) return "Very Strong";
  if (score >= t.strong) return "Strong";
  if (score >= t.moderate) return "Moderate";
  return "Emerging";
}

// Keep a single vote for syndicated copies. Retain the most reliable citation.
// Distinct signal sets still belong in the model even when the text is identical.
export function uniquePassages(records: EvidenceRecord[], bySignal = true): EvidenceRecord[] {
  const kept = new Map<string, EvidenceRecord>();
  for (const record of records) {
    const text = record.rawExcerpt?.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
    const key = JSON.stringify([text || record.id, bySignal ? [...record.signals].sort() : null]);
    const old = kept.get(key);
    if (!old || recordContribution(record) > recordContribution(old)) kept.set(key, record);
  }
  return [...kept.values()];
}

export function scoreClaim(support: EvidenceRecord[], contradicting: EvidenceRecord[] = []): ConfidenceBreakdown {
  support = uniquePassages(support, false);
  contradicting = uniquePassages(contradicting, false);
  const n = support.length;
  if (n === 0) {
    return { score: 0, label: "Emerging", evidenceCount: 0, sourceBreadth: 0, repetition: 0, crossSource: 0, recency: 0, volume: 0, contradictionPenalty: 0 };
  }
  const types = new Set(support.map((e) => e.sourceType)).size;
  const repetition = 1 + Math.log(n) / Math.log(SCORING.repetitionLogBase) / 4;
  const crossSource = Math.min(SCORING.crossSourceMax, 1 + (types - 1) * SCORING.crossSourceBonusPerType);
  const base = support.reduce((s, e) => s + recordContribution(e), 0);
  const sum = base * repetition * crossSource;
  let score = 100 * (1 - Math.exp(-sum / SCORING.saturationK));
  if (n < SCORING.minEvidenceForStrong) score = Math.min(score, SCORING.thresholds.strong - 1);
  const penalty = Math.min(SCORING.contradictionPenaltyMax, contradicting.length * SCORING.contradictionPenaltyPerRecord);
  score = clamp(Math.round(score - penalty));
  const recency = support.reduce((s, e) => s + e.recencyWeight, 0) / n;
  return {
    score, label: confidenceLabel(score), evidenceCount: n, sourceBreadth: types,
    repetition: Number(repetition.toFixed(2)), crossSource: Number(crossSource.toFixed(2)),
    recency: Number(recency.toFixed(2)), volume: Number(base.toFixed(2)), contradictionPenalty: penalty,
  };
}

/** Relative signal strength 0-100 among a set of competing signals (not a measurement). */
export function relativeStrength(values: Record<string, number>): Record<string, number> {
  const max = Math.max(0.0001, ...Object.values(values));
  return Object.fromEntries(Object.entries(values).map(([k, v]) => [k, Math.round((v / max) * 100)]));
}
