// Emotion Profile — Phase 3
//
// Tags high-confidence excerpts with emotions and computes tone arcs over time.
//
// Emotions detected: anger, trust, fear, joy, anticipation, skepticism, confidence, anxiety
//
// This is rule-based keyword detection for speed and privacy (no external API call needed).
// Each excerpt gets an emotion tag with a score; the subject's overall profile shows the
// dominant emotions and how tone shifts chronologically.

import type { EvidenceRecord } from "../types";
import type { TriangulatedClaim } from "./triangulation";

export type EmotionLabel =
  | "anger" | "trust" | "fear" | "joy" | "anticipation"
  | "skepticism" | "confidence" | "anxiety" | "neutral";

export interface EmotionTag {
  label: EmotionLabel;
  score: number; // 0-100
}

export interface ExcerptEmotion {
  evidenceId: string;
  rawExcerpt: string;
  date: string;
  sourceUrl?: string;
  claimKey?: string;
  emotions: EmotionTag[];       // top emotions for this excerpt
  dominant: EmotionLabel;       // highest scoring emotion
  confidence: number;           // confidence of the source claim (0-100)
}

export interface TonePoint {
  date: string;
  dominant: EmotionLabel;
  confidence: number;
  excerptCount: number;
}

export interface EmotionProfile {
  subjectId: string;
  excerpts: ExcerptEmotion[];
  dominantEmotions: EmotionTag[];     // overall top emotions across all excerpts
  toneArc: TonePoint[];               // chronological tone shifts
  volatility: number;                 // 0-100, how much tone swings over time
  keyInsights: string[];              // human-readable insights
}

const EMOTION_KEYWORDS: Record<EmotionLabel, RegExp[]> = {
  anger: [
    /\bangr\b|\bfuriou\b|\boutrage\b|\bhostile\b|\brage\b|\birate\b|\bvent\b|\bscreaming\b|\bfuming\b/i,
    /\bhostile|belligerent|vengeful|spiteful|resentful|bitter\b/i,
  ],
  trust: [
    /\btrust\b|\btrusted\b|\btrustworth\b|\bloyal\b|\bdependable\b|\breliable\b|\bintegrity\b|\bhonest\b/i,
    /\bcount on|rely on|confidence in|faith in|believe in\b/i,
  ],
  fear: [
    /\bfear\b|\bafraid\b|\bterrified\b|\banxious\b|\bworried\b|\bdread\b|\bpanic\b|\balarm\b|\bthreaten\b/i,
    /\brisky|dangerous|perilous|precarious|threatening|ominous\b/i,
  ],
  joy: [
    /\bjoy\b|\bhappy\b|\bdelighted\b|\bthrilled\b|\bexcited\b|\bpleased\b|\bgreat\b|\bwonderful\b|\bcelebrat\b/i,
    /\bproud|grateful|thankful|blessed|fortunate|ecstatic|elated\b/i,
  ],
  anticipation: [
    /\banticipat\b|\bexpect\b|\bawait\b|\blook forward\b|\bcoming\b|\bupcoming\b|\bsoon\b|\bimminent\b|\bnext\b/i,
    /\bplan|prepare|get ready|gear up|looking ahead|on the horizon\b/i,
  ],
  skepticism: [
    /\bskeptic\b|\bdoubt\b|\bquestion\b|\buncertain\b|\bunsure\b|\bwonder if\b|\bhard to believe\b|\bseems unlikely\b/i,
    /\bsuspicious|dubious|questionable|debatable|controversial|unclear|ambiguous\b/i,
  ],
  confidence: [
    /\bconfident\b|\bcouldn't be more\b|\babsolutely\b|\bdefinitely\b|\bcertain\b|\bsure\b|\bguarantee\b|\bwill\b/i,
    /\bknow|certain|positive|assured|determined|resolute|firm|steadfast\b/i,
  ],
  anxiety: [
    /\banxiet\b|\bstress\b|\boverwhelm\b|\bpressure\b|\btense\b|\buneasy\b|\bnervous\b|\brestless\b|\bconcern\b/i,
    /\bworry|burden|strain|tense|uneasy|jittery|on edge|worried sick\b/i,
  ],
  neutral: [/\./],
};

function detectEmotions(text: string): EmotionTag[] {
  const scores: Record<EmotionLabel, number> = {} as Record<EmotionLabel, number>;
  const lower = text.toLowerCase();

  for (const [label, patterns] of Object.entries(EMOTION_KEYWORDS)) {
    let score = 0;
    for (const re of patterns) {
      const matches = lower.match(re);
      if (matches) score += matches.length * 20;
    }
    scores[label as EmotionLabel] = Math.min(100, score);
  }

  // Convert to tags, sorted by score desc, exclude neutral unless nothing else
  const tags: EmotionTag[] = Object.entries(scores)
    .filter(([, s]) => s > 0)
    .map(([label, score]) => ({ label: label as EmotionLabel, score }))
    .sort((a, b) => b.score - a.score);

  if (tags.length === 0 || (tags.length === 1 && tags[0].label === "neutral")) {
    return [{ label: "neutral", score: 50 }];
  }

  // Remove neutral if we have other emotions
  const nonNeutral = tags.filter((t) => t.label !== "neutral");
  if (nonNeutral.length) return nonNeutral.slice(0, 3);
  return tags.slice(0, 3);
}

function excerptDate(e: EvidenceRecord): string {
  return e.date || "1970-01-01";
}

export function profileEmotions(
  subjectId: string,
  evidence: EvidenceRecord[],
  claims: TriangulatedClaim[],
  minConfidence: number = 60,
): EmotionProfile {
  // Only tag high-confidence excerpts so we don't profile on weak signals
  const highConf = evidence.filter((e) => (e.confidence ?? 0) >= minConfidence);

  const excerptEmotions: ExcerptEmotion[] = highConf.map((e) => {
    const emotions = detectEmotions(e.rawExcerpt);
    const dominant = emotions[0]?.label ?? "neutral";
    const claim = claims.find((c) => c.claimKey === e.claimKey);
    return {
      evidenceId: e.id,
      rawExcerpt: e.rawExcerpt,
      date: excerptDate(e),
      sourceUrl: e.sourceUrl,
      claimKey: e.claimKey,
      emotions,
      dominant,
      confidence: claim ? claim.breakdown.score : e.confidence ?? 0,
    };
  });

  // Sort chronologically
  excerptEmotions.sort((a, b) => a.date.localeCompare(b.date));

  // Overall dominant emotions
  const emotionTotals: Record<EmotionLabel, number> = {} as Record<EmotionLabel, number>;
  for (const ex of excerptEmotions) {
    for (const { label, score } of ex.emotions) {
      emotionTotals[label] = (emotionTotals[label] ?? 0) + score;
    }
  }
  const dominantEmotions = Object.entries(emotionTotals)
    .map(([label, score]) => ({ label: label as EmotionLabel, score: Math.round(score / Math.max(1, excerptEmotions.length)) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  // Tone arc: group by date, pick dominant emotion per date
  const byDate = new Map<string, ExcerptEmotion[]>();
  for (const ex of excerptEmotions) {
    const arr = byDate.get(ex.date) ?? [];
    arr.push(ex);
    byDate.set(ex.date, arr);
  }
  const toneArc: TonePoint[] = [];
  for (const [date, exs] of byDate) {
    const emoCounts = new Map<EmotionLabel, number>();
    for (const ex of exs) {
      emoCounts.set(ex.dominant, (emoCounts.get(ex.dominant) ?? 0) + 1);
    }
    const dominant = [...emoCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "neutral";
    const avgConf = Math.round(exs.reduce((s, e) => s + e.confidence, 0) / exs.length);
    toneArc.push({ date, dominant, confidence: avgConf, excerptCount: exs.length });
  }
  toneArc.sort((a, b) => a.date.localeCompare(b.date));

  // Volatility: how often dominant emotion changes between consecutive tone points
  let changes = 0;
  for (let i = 1; i < toneArc.length; i++) {
    if (toneArc[i].dominant !== toneArc[i - 1].dominant) changes++;
  }
  const volatility = toneArc.length > 1 ? Math.round((changes / (toneArc.length - 1)) * 100) : 0;

  // Key insights
  const keyInsights: string[] = [];
  const topEmotion = dominantEmotions[0];
  if (topEmotion) {
    keyInsights.push(`Dominant emotional tone: ${topEmotion.label} (avg score ${topEmotion.score}).`);
  }
  if (volatility > 50) {
    keyInsights.push(`High emotional volatility (${volatility}%) — tone shifts frequently across sources.`);
  } else if (volatility > 25) {
    keyInsights.push(`Moderate emotional volatility (${volatility}%) — some tonal shifts over time.`);
  } else {
    keyInsights.push(`Emotionally stable tone (${volatility}%) — consistent emotional register across sources.`);
  }
  const angerScore = emotionTotals["anger"] ?? 0;
  const fearScore = emotionTotals["fear"] ?? 0;
  if (angerScore > 100 || fearScore > 100) {
    keyInsights.push("Elevated anger or fear detected — subject may be responding to perceived threat or conflict.");
  }
  const trustScore = emotionTotals["trust"] ?? 0;
  const confidenceScore = emotionTotals["confidence"] ?? 0;
  if (trustScore > 150 || confidenceScore > 150) {
    keyInsights.push("Strong trust and confidence signals — subject appears secure in their position.");
  }
  if (keyInsights.length === 0) {
    keyInsights.push("Mixed emotional register — no single dominant emotion across sources.");
  }

  return {
    subjectId,
    excerpts: excerptEmotions,
    dominantEmotions,
    toneArc,
    volatility,
    keyInsights,
  };
}
