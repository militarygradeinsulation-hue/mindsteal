/**
 * Native COG maintenance adapter. Inspired by COG-second-brain's dream, quotes,
 * orphans, stale and knowledge-consolidation checks (MIT; see docs/cog-maintenance.md).
 * Actual records remain in the owner's existing Mindprint vault.
 */
import type { AppState, AuditEvent, EvidenceRecord, Mindprint, SourceDocument } from "./types";
import { canonicalSourceUrl, eligibleEvidence, factsOnlyMindprint, isIdentityBoundSource, isSubstantivePassage, normalizedText } from "./facts-only";
import { withRecoveredEvidence } from "./extract";

export const COG_VERSION = "cog-1";
export const COG_INTERVAL_MS = 7 * 86400000;
const STALE_MS = 90 * 86400000;
const MAX_NEW = 40;
const MAX_SAVED = 1200;
const AUDIT_LIMIT = 300;
const hash = (value: string) => {
  let a = 2166136261, b = 5381;
  for (let i = 0; i < value.length; i++) { const c = value.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b, 33) ^ c; }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
};
const fingerprints = new WeakMap<Mindprint, string>();
/** Content, not updatedAt, determines whether a new audit is required. */
export function cogFingerprint(mp: Mindprint): string {
  const cached = fingerprints.get(mp);
  if (cached) return cached;
  const key = COG_VERSION + "-" + hash(JSON.stringify([mp.subject, mp.sources ?? [], mp.evidence ?? [], mp.dossier, mp.predictionOutcomes ?? []]));
  fingerprints.set(mp, key);
  return key;
}
const docKey = (s: SourceDocument) => s.url ? canonicalSourceUrl(s.url) : "capture:" + s.id;
const quoteKey = (e: EvidenceRecord) => normalizedText(e.rawExcerpt);
const evidenceKey = (e: EvidenceRecord) => e.sourceId + ":" + quoteKey(e);
const validNow = (date: string) => { const t = Date.parse(date); return Number.isFinite(t) ? t : 0; };
export type CogIssueKind = "missing-source" | "identity" | "quote" | "duplicate" | "unindexed" | "stale" | "conflict";
export type CogIssue = { id: string; kind: CogIssueKind; title: string; detail: string; evidence?: EvidenceRecord; source?: SourceDocument; cites?: { text: string; sourceUrl: string }[] };
export type CogPattern = { signal: string; documents: number; excerpts: EvidenceRecord[] };
export type CogMetrics = { sources: number; bound: number; saved: number; verified: number; recoverable: number; issues: number; stale: number; patterns: number; outcomes: number };
export type CogAuditRecord =
  | { kind: "run"; fingerprint: string; trigger: "automatic" | "manual"; metrics: CogMetrics; added: number }
  | { kind: "review"; issueId: string; reviewed: boolean };
export type CogReport = { fingerprint: string; metrics: CogMetrics; issues: CogIssue[]; patterns: CogPattern[]; verified: EvidenceRecord[]; candidates: EvidenceRecord[] };

const patternSignals = /^(?:think|lead|exec|decision|comm|change|lang|learn|risk)\./;
function groupPatterns(records: EvidenceRecord[], sources: Map<string, SourceDocument>): CogPattern[] {
  const groups = new Map<string, Map<string, EvidenceRecord>>();
  for (const e of records) {
    const source = sources.get(e.sourceId);
    if (!source || source.type === "meeting_notes" || source.type === "meeting_transcript" || source.observationType !== "observed") continue;
    const key = docKey(source);
    for (const signal of e.signals ?? []) {
      if (!patternSignals.test(signal)) continue;
      const group = groups.get(signal) ?? new Map<string, EvidenceRecord>();
      if (!group.has(key)) group.set(key, e);
      groups.set(signal, group);
    }
  }
  return [...groups].filter(([, records]) => records.size >= 3)
    .map(([signal, records]) => ({ signal, documents: records.size, excerpts: [...records.values()].slice(0, 8) }))
    .sort((a, b) => b.documents - a.documents || a.signal.localeCompare(b.signal));
}
/** Check saved captures, not the live external website. "Verified" means source and
 * quotation traceability only, never the truth of the claim or measured cognition. */
export function cogReport(mp: Mindprint, now: string): CogReport {
  const sources = mp.sources ?? [], raw = mp.evidence ?? [];
  const byId = new Map(sources.map(s => [s.id, s]));
  const bound = sources.filter(s => isIdentityBoundSource(s, mp));
  const boundIds = new Set(bound.map(s => s.id));
  const verified = eligibleEvidence(mp, raw);
  const recovered = withRecoveredEvidence(mp).evidence;
  const rawKeys = new Set(raw.map(evidenceKey));
  const rawIds = new Set(raw.map(e => e.id));
  // Exact source text, non-inferred and attributable to the selected subject.
  // Recovered user-supplied passages stay in the derived index, not auto-promoted.
  const candidates = recovered.filter(e => {
    const s = byId.get(e.sourceId);
    return !!s && s.observationType === "observed" && e.observationType === "observed" &&
      boundIds.has(s.id) && !rawKeys.has(evidenceKey(e)) && !rawIds.has(e.id) &&
      isSubstantivePassage(e.rawExcerpt) && normalizedText(s.text).includes(quoteKey(e));
  });
  const patterns = groupPatterns(recovered, byId);
  const issues: CogIssue[] = [];
  const add = (kind: CogIssueKind, key: string, title: string, detail: string, extra: Pick<CogIssue, "evidence" | "source" | "cites"> = {}) =>
    issues.push({ id: kind + "-" + hash(key), kind, title, detail, ...extra });
  const seen = new Set<string>();
  for (const e of raw) {
    const s = byId.get(e.sourceId), key = evidenceKey(e);
    if (!s) add("missing-source", key, "Missing source record", "The saved excerpt has no matching source ID. Retained for review; excluded from verified recall.", { evidence: e });
    else if (!boundIds.has(s.id) || e.observationType === "inferred") add("identity", key + s.name, "Source not eligible", "The source is not identity-bound, is a preview, or the record is inferred. It is not promoted to evidence.", { evidence: e, source: s });
    else if (!isSubstantivePassage(e.rawExcerpt) || !normalizedText(s.text).includes(quoteKey(e))) add("quote", key + hash(s.text), "Quotation needs review", "The excerpt is not a substantive verbatim passage in the saved source. The original is preserved.", { evidence: e, source: s });
    else if (seen.has(quoteKey(e))) add("duplicate", key + e.id, "Repeated passage", "Repeated wording does not add independent support. The original is retained.", { evidence: e, source: s });
    else {
      seen.add(quoteKey(e));
      if ((e.conflictCount ?? 0) > 0) add("conflict", key + e.conflictCount, "Existing conflict flag", "The saved analysis flagged contrary evidence. Compare primary sources before resolving.", { evidence: e, source: s });
    }
  }
  const indexed = new Set(recovered.map(e => e.sourceId));
  for (const s of bound) {
    if (!indexed.has(s.id)) add("unindexed", s.id + hash(s.text), "No eligible excerpt", "This source is retained but no supporting professional excerpt was recovered.", { source: s });
    const date = validNow(s.date);
    if (date && validNow(now) - date > STALE_MS) add("stale", s.id + s.date, "Older source capture", "Capture is over 90 days old. Historical evidence can remain valid; refresh if current status matters.", { source: s });
  }
  // Only the existing facts-only citation gate can admit contrary quotations.
  const supported = factsOnlyMindprint(mp).dossier?.inferences ?? [];
  for (const h of supported) if (h.contradicting?.length) add("conflict", h.claim + JSON.stringify(h.contradicting), "Cited contrary passage", h.claim + " — competing evidence is retained, not automatically resolved.", { cites: [...h.supporting, ...h.contradicting].slice(0, 8) });
  const uniqueIssues = [...new Map(issues.map(i => [i.id, i])).values()];
  return {
    fingerprint: cogFingerprint(mp),
    metrics: { sources: sources.length, bound: bound.length, saved: raw.length, verified: verified.length, recoverable: candidates.length, issues: uniqueIssues.length, stale: uniqueIssues.filter(i => i.kind === "stale").length, patterns: patterns.length, outcomes: (mp.predictionOutcomes ?? []).filter(o => o.result === "confirmed" || o.result === "refuted").length },
    issues: uniqueIssues, patterns, verified, candidates,
  };
}
const counts = ["sources", "bound", "saved", "verified", "recoverable", "issues", "stale", "patterns", "outcomes"] as const;
export function cogRuns(events: readonly AuditEvent[], id: string) {
  return events.filter((e): e is AuditEvent & { cog: Extract<CogAuditRecord, {kind:"run"}> } =>
    e.target === id && e.cog?.kind === "run" && typeof e.cog.fingerprint === "string" &&
    !!e.cog.metrics && counts.every(k => Number.isFinite(e.cog?.kind === "run" ? e.cog.metrics[k] : NaN)) &&
    Number.isFinite(e.cog.added) && validNow(e.at) > 0
  ).sort((a, b) => b.at.localeCompare(a.at));
}
export function cogReviewed(events: readonly AuditEvent[], id: string) {
  const out = new Map<string, boolean>();
  for (const e of [...events].sort((a,b) => b.at.localeCompare(a.at))) {
    if (e.target === id && e.cog?.kind === "review" && typeof e.cog.issueId === "string" && typeof e.cog.reviewed === "boolean" && !out.has(e.cog.issueId)) out.set(e.cog.issueId, e.cog.reviewed);
  }
  return out;
}
export function cogDue(mp: Mindprint, events: readonly AuditEvent[], now: string) {
  if (mp.demo) return false;
  const last = cogRuns(events, mp.id)[0];
  return !last || last.cog.fingerprint !== cogFingerprint(mp) || validNow(now) - validNow(last.at) >= COG_INTERVAL_MS || (last.cog.added > 0 && last.cog.metrics.recoverable > 0 && last.cog.metrics.saved < MAX_SAVED);
}
const prependAudit = (audit: AuditEvent[], event: AuditEvent) => [event, ...audit.filter(e => e.id !== event.id)].slice(0, AUDIT_LIMIT);
/** Add only newly recovered source excerpts, never rewrite or delete old evidence.
 * The second check reads the new profile independently. Any failure leaves evidence untouched.
 * The rest remains visible through the existing derived evidence index, independent of the write cap. */
export function runCogMaintenance(state: AppState, id: string, now: string, trigger: "automatic" | "manual"): AppState {
  const original = state.mindprints.find(p => p.id === id && !p.demo);
  if (!original || (trigger === "automatic" && !cogDue(original, state.audit, now))) return state;
  const before = cogReport(original, now);
  const additions = before.candidates.slice(0, Math.max(0, Math.min(MAX_NEW, MAX_SAVED - before.metrics.saved)));
  const proposed = additions.length ? { ...original, evidence: [...(original.evidence ?? []), ...additions], updatedAt: now } : original;
  const accepted = new Set(eligibleEvidence(proposed, proposed.evidence).map(e => e.id));
  const safe = additions.filter(e => accepted.has(e.id));
  const next = safe.length ? { ...original, evidence: [...(original.evidence ?? []), ...safe], updatedAt: now } : original;
  const after = safe.length ? cogReport(next, now) : before;
  const event: AuditEvent = {
    id: "cog:" + hash(id + after.fingerprint + (trigger === "automatic" ? now.slice(0,10) : now)),
    at: now, actor: "COG maintenance", target: id,
    action: "COG " + trigger + " check: " + after.metrics.verified + " traceable excerpts, " + safe.length + " recovered, " + after.metrics.issues + " review items",
    cog: { kind: "run", fingerprint: after.fingerprint, trigger, metrics: after.metrics, added: safe.length },
  };
  return {...state, mindprints: next === original ? state.mindprints : state.mindprints.map(p => p.id === id ? next : p), audit: prependAudit(state.audit, event)};
}
export function reviewCogIssue(state: AppState, id: string, issueId: string, reviewed: boolean, now: string): AppState {
  const mp = state.mindprints.find(p => p.id === id && !p.demo);
  if (!mp || !cogReport(mp, now).issues.some(i => i.id === issueId)) return state;
  if ((cogReviewed(state.audit, id).get(issueId) ?? false) === reviewed) return state;
  const event: AuditEvent = {
    id: "cog-review:" + hash(id + issueId + now), target: id, at: now, actor: "Owner",
    action: "COG review " + (reviewed ? "acknowledged" : "reopened") + " (source unchanged)",
    cog: { kind: "review", issueId, reviewed },
  };
  return { ...state, audit: prependAudit(state.audit, event) };
}
