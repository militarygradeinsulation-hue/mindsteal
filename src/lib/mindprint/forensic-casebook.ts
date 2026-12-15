/**
 * Forensic Casebook (deterministic / client-safe)
 *
 * Evidence diagnostics, a consistency matrix inspired by Analysis of
 * Competing Hypotheses (ACH), source provenance, duplicate detection and a
 * dated source timeline. Models observed PROFESSIONAL communications only.
 *
 * CRITICAL: Compatibility with an explanation is not proof, source count is
 * not independent corroboration, and no mental state / personal life claim is
 * drawn from public social-media material.
 */
import type { EvidenceRecord, Mindprint, SourceDocument } from "./types";
import type { Model } from "./model";
import { withRecoveredEvidence } from "./extract";
import { isIdentityBoundSource, isSubstantivePassage, normalizedText, professionalPassageLabel } from "./facts-only";

export type EvidenceFit = "distinct" | "shared" | "unrelated";
export type ForensicSource = {
  id: string; label: string; type: SourceDocument["type"]; date: string;
  origin: string; url?: string; verification: SourceDocument["observationType"];
  excerptCount: number; textLength: number; flags: string[];
};
export type ForensicHypothesis = {
  id: string; label: string; explanation: string; question: string;
  specific: number; compatible: number; outlets: number;
  excerptIds: string[]; limitation: string;
};
export type ForensicMatrixRow = {
  id: string; sourceId: string; date: string; source: string; excerpt: string;
  outlet: string; fits: Record<string, EvidenceFit>; specificTo: string | null;
  context: string; signals: string[]; url?: string;
};
export type ForensicTimelineEvent = {
  id: string; date: string; type: "source" | "snapshot"; title: string;
  explanation: string; sourceId?: string; url?: string;
};
export type ForensicCasebook = {
  sources: ForensicSource[]; hypotheses: ForensicHypothesis[]; matrix: ForensicMatrixRow[];
  timeline: ForensicTimelineEvent[]; audit: {
    totalSources: number; usableSources: number; usableEvidence: number; uniqueExcerpts: number;
    duplicateExcerpts: number; attributedOutlets: number; missingEvidenceSources: number;
  };
  flags: string[]; nextQuestions: string[]; methodologicalNote: string;
};

const HYPOTHESES = [
  {
    id: "evidence", label: "Evidence-oriented communication",
    explanation: "This person repeatedly communicates through measurement, proof, systems or tangible outcomes.",
    signals: ["comm.data", "think.analytical", "trust.evidence", "proof.roi", "proof.case", "proof.technical", "proof.demo"],
    question: "Tell me about a major decision where you did not have reliable data. What made you comfortable proceeding?",
    limitation: "Public use of numbers may be presentation style or employer expectations, not a personal need for certainty.",
  },
  {
    id: "accountability", label: "Accountability and operating structure",
    explanation: "Process, delivery, ownership and shared responsibility feature in the person's professional descriptions.",
    signals: ["lead.accountability", "exec.focus", "exec.process", "think.operational", "lead.team", "comm.collective"],
    question: "Describe a time you gave a team latitude instead of putting a process in place. Why did you choose that?",
    limitation: "Operational vocabulary can be required by the person's job, not reflect their underlying preference.",
  },
  {
    id: "uncertainty", label: "Experimentation and downside management",
    explanation: "Public material refers to testing ideas, implementing change or reducing practical implementation risk.",
    signals: ["risk.cautious", "risk.experimental", "decision.implementation", "proof.pilot", "change.positive"],
    question: "When did you choose to make a substantial change without piloting it first? What made the risk acceptable?",
    limitation: "Speaking about risk or pilots does not establish risk tolerance or an emotional response to uncertainty.",
  },
  {
    id: "collaboration", label: "Relationship and collaboration framing",
    explanation: "Team autonomy, collaboration, rapport and shared context are salient in their professional statements.",
    signals: ["trust.rapport", "trust.social", "lead.autonomy", "lead.culture", "think.people", "decision.consensus"],
    question: "What is an example of disagreeing with a trusted colleague? How did you make the final decision?",
    limitation: "Polite posts and team messaging alone do not establish private relationship patterns.",
  },
] as const;

export function evidenceFingerprint(text: string): string {
  return text.toLowerCase().replace(/[\u2018\u2019\u201c\u201d]/g, "'")
    .replace(/[^a-z0-9]+/g, " ").trim();
}
function publishedDate(date: string): string | null {
  const ms = Date.parse(date);
  return Number.isFinite(ms) ? new Date(ms).toISOString().slice(0, 10) : null;
}
function safeUrl(url?: string): string | undefined {
  try {
    if (!url) return;
    const u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") return;
    if (u.username || u.password) return;
    return u.href;
  } catch { return; }
}
function originOf(source: SourceDocument): string {
  const url = safeUrl(source.url);
  if (!url) return "local:" + source.id;
  return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
}
function realEvidence(mp: Mindprint): EvidenceRecord[] {
  const seen = new Set<string>();
  return mp.evidence.filter(e => {
    if (e.observationType === "inferred" || !e.rawExcerpt?.trim() || !e.sourceId) return false;
    const key = e.sourceId + ":" + evidenceFingerprint(e.rawExcerpt);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
/** Describe the material, not an unobserved personality trait. */
function evidenceContext(e: EvidenceRecord): string | null {
  const topic = professionalPassageLabel(e.rawExcerpt);
  if (topic) return topic;
  const labels: Record<string, string> = {
    communication: "Communication sample", decision: "Decision context", trust: "Credibility references",
    risk: "Risk context", leadership: "Leadership context", priorities: "Professional priorities",
    execution: "Work and delivery", "strategic thinking": "Strategy and reasoning",
    "relationship style": "Collaboration context", language: "Language sample", attention: "Professional topics",
    learning: "Professional learning", "change orientation": "Change and innovation",
  };
  return e.signals.some(k => /^(?:comm|decision|trust|risk|lead|exec|think|lang|change|proof|fact)\./.test(k)) ? labels[e.category] || null : null;
}

export function buildForensicCasebook(mp: Mindprint, model: Model): ForensicCasebook {
  const rawEvidence = realEvidence(mp);
  const bySource = new Map(mp.sources.map(s => [s.id, s]));
  const recovered = withRecoveredEvidence(mp).evidence;
  const validEvidence = recovered.filter(e => {
    const source = bySource.get(e.sourceId);
    return !!source && isIdentityBoundSource(source, mp) && isSubstantivePassage(e.rawExcerpt) && normalizedText(source.text).includes(normalizedText(e.rawExcerpt));
  });
  // Preserve diagnostic counts for valid mirrored copies without letting them inflate findings.
  const validRaw = rawEvidence.filter(e => { const src = bySource.get(e.sourceId); return !!src && isIdentityBoundSource(src, mp) && isSubstantivePassage(e.rawExcerpt) && normalizedText(src.text).includes(normalizedText(e.rawExcerpt)); });
  const sourceEvidence = new Map<string, EvidenceRecord[]>();
  for (const e of validEvidence) sourceEvidence.set(e.sourceId, [...(sourceEvidence.get(e.sourceId) ?? []), e]);

  const sources: ForensicSource[] = mp.sources.map(s => {
    const date = publishedDate(s.date) || "Date unknown";
    const flags: string[] = [];
    if (!s.text?.trim()) flags.push("No source text");
    if (!publishedDate(s.date)) flags.push("Unverified date");
    if (!safeUrl(s.url)) flags.push("No independently retrievable source URL");
    if (s.observationType !== "observed") flags.push("Source provenance not independently established");
    return {
      id: s.id, label: s.name, type: s.type, date, origin: originOf(s),
      ...(safeUrl(s.url) ? { url: safeUrl(s.url) } : {}),
      verification: s.observationType, excerptCount: sourceEvidence.get(s.id)?.length ?? 0,
      textLength: s.text?.length ?? 0, flags,
    };
  });
  const normalized = new Map<string, string>();
  let duplicateExcerpts = 0;
  for (const e of validRaw) {
    const fingerprint = evidenceFingerprint(e.rawExcerpt);
    if (!fingerprint) continue;
    if (normalized.has(fingerprint)) duplicateExcerpts++;
    else normalized.set(fingerprint, e.id);
  }
  // Keep one representative per excerpt, even when it appears in several
  // sources. Mirrored quotes must not inflate "support".
  const unique = new Map<string, EvidenceRecord>();
  for (const e of validEvidence) {
    const key = evidenceFingerprint(e.rawExcerpt);
    if (key && !unique.has(key)) unique.set(key, e);
  }
  const evidence = [...unique.values()];
  const matrix: ForensicMatrixRow[] = evidence.flatMap(e => {
    const matched = HYPOTHESES.filter(h => h.signals.some(s => e.signals.includes(s as string))).map(h => h.id);
    const fits: Record<string, EvidenceFit> = {};
    for (const h of HYPOTHESES) fits[h.id] =
      !matched.includes(h.id) ? "unrelated" : matched.length === 1 ? "distinct" : "shared";
    const context = evidenceContext(e) || HYPOTHESES.find(h => matched.includes(h.id))?.label;
    if (!context) return [];
    const source = bySource.get(e.sourceId)!;
    return [{
      id: e.id, sourceId: e.sourceId, date: publishedDate(source.date) || "",
      source: source.name, excerpt: e.rawExcerpt,
      outlet: originOf(source), url: safeUrl(source.url), context, signals: e.signals,
      fits, specificTo: matched.length === 1 ? matched[0] : null,
    }];
  });
  const hypotheses: ForensicHypothesis[] = HYPOTHESES.map(h => {
    const matches = matrix.filter(row => row.fits[h.id] !== "unrelated");
    return {
      id: h.id, label: h.label, explanation: h.explanation, question: h.question,
      specific: matches.filter(row => row.fits[h.id] === "distinct").length,
      compatible: matches.length,
      outlets: new Set(matches.map(row => row.outlet).filter(x => x !== "unlinked" && !x.startsWith("local:"))).size,
      excerptIds: matches.map(row => row.id), limitation: h.limitation,
    };
  });
  const timeline: ForensicTimelineEvent[] = [
    ...sources.filter(s => s.date !== "Date unknown" && s.textLength).map(s => ({
      id: "s:" + s.id, date: s.date, type: "source" as const,
      title: s.label, explanation: "Date recorded for this source, not necessarily when the described event happened.",
      sourceId: s.id, ...(s.url ? { url: s.url } : {}),
    })),
    ...mp.snapshots.flatMap(s => {
      const date = publishedDate(s.date);
      return date ? [{
        id: "snapshot:" + s.id, date, type: "snapshot" as const,
        title: "Saved Mindprint snapshot", explanation: "Previously saved model state, not independently observed behavior.",
      }] : [];
    }),
  ].sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id)).slice(0, 24);
  const attributedOutlets = new Set(sources.filter(s =>
    s.url && s.verification === "observed" && s.textLength).map(s => s.origin)).size;
  const missingEvidenceSources = rawEvidence.filter(e => !bySource.has(e.sourceId)).length;
  const flags: string[] = [];
  if (!validEvidence.length) flags.push("No usable text-based observations. Do not generate a psychological profile from a name or URL.");
  if (attributedOutlets < 2) flags.push("Fewer than two attributable publication outlets. Cross-source corroboration is limited.");
  if (duplicateExcerpts) flags.push(duplicateExcerpts + " repeated excerpts were collapsed; repeated copies are not independent confirmation.");
  if (missingEvidenceSources) flags.push(missingEvidenceSources + " evidence records have no matching saved source document.");
  if (sources.some(s => s.date === "Date unknown")) flags.push("Some sources have unverified dates; chronology is incomplete.");
  if (sources.some(s => s.verification === "user_provided")) flags.push("Some materials were supplied by a user and have not been independently authenticated.");
  if (model.contradictions.length) flags.push(model.contradictions.length + " potential statement/behavior tensions require human review; they are not proof of deception.");
  const supported = hypotheses.filter(h => h.compatible > 0);
  if (supported.length > 1 && supported.every(h => h.specific === 0)) flags.push("Observed excerpts fit multiple explanations; this is low-diagnostic evidence.");
  const nextQuestions = [
    ...hypotheses.filter(h => h.compatible).sort((a, b) => a.specific - b.specific).slice(0, 3).map(h => h.question),
    "Which documented decision shows what this person actually did when priorities conflicted?",
    "Is the language their own, ghostwritten, or a required corporate message?",
  ].filter((x, i, all) => all.indexOf(x) === i).slice(0, 5);

  return {
    sources, hypotheses, matrix, timeline,
    audit: {
      totalSources: sources.length, usableSources: sources.filter(s => s.textLength > 0).length,
      usableEvidence: validEvidence.length + duplicateExcerpts, uniqueExcerpts: unique.size, duplicateExcerpts,
      attributedOutlets, missingEvidenceSources,
    }, flags, nextQuestions,
    methodologicalNote: "ACH-inspired consistency review. Ratings show whether an excerpt is compatible with an explanation and whether it distinguishes that explanation from others. This is not a validated psychological instrument, calibrated likelihood, proof of causation, or evidence of concealed private motives. Competing explanations may coexist.",
  };
}
