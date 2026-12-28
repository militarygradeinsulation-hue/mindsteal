import type { EvidenceRecord, Mindprint, PersonMemory } from "./types";
import { factsOnlyMindprint, isAttributedSpeech } from "./facts-only";
import { withRecoveredEvidence } from "./extract";

const stop = new Set("about again also are been being can could did does from had has have how into just may more most much only our please said should some than that the their them then there these they this those through too was were what when where which who why will with would you your".split(" "));
const fold = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
function tokens(s: string): string[] {
  return [...new Set((fold(s).match(/[\p{L}\p{N}]{3,}/gu) ?? []).filter(w => !stop.has(w)))];
}
// Limited, explicit topic vocabulary; not a vector embedding or a psychological inference.
const topics = [
  ["decisions", "decision", "decide", "decided", "choice", "choose"],
  ["leadership", "leader", "leading", "manager", "management"],
  ["communication", "communicate", "speaking", "conversation", "message"],
  ["execution", "execute", "delivery", "deliver", "implementation", "implement"],
  ["risk", "risks", "uncertainty", "caution", "mitigation"],
  ["revenue", "sales", "income", "turnover"],
  ["strategy", "strategic", "planning", "plan"],
  ["evidence", "proof", "verification", "verify", "corroboration"],
];
function matchedToken(term: string, words: Set<string>): number {
  if (words.has(term)) return 1;
  const group = topics.find(t => t.includes(term));
  return group?.some(w => words.has(w)) ? 0.45 : 0;
}
const time = (s: string) => { const n = Date.parse(s); return Number.isFinite(n) ? n : 0; };
export type RecallHit<T> = { record: T; score: number; terms: string[] };
/** Exact and explicit related-topic matching, with rare terms weighted more highly.
 * Results are deterministic. Date breaks ties, never makes an unrelated record a match. */
export function rankRecall<T>(rows: readonly T[], query: string, text: (row: T) => string, date: (row: T) => string, limit: number): RecallHit<T>[] {
  const terms = tokens(query.slice(0, 2500)).slice(0, 32);
  const indexed = rows.map(record => ({ record, words: new Set(tokens(text(record))), date: time(date(record)) }));
  const weights = terms.map(term => 1 + Math.log((indexed.length + 1) / (1 + indexed.filter(x => matchedToken(term, x.words) > 0).length)));
  return indexed.map(row => {
    const matches = terms.map(term => matchedToken(term, row.words));
    return { record: row.record, score: matches.reduce((s, hit, i) => s + hit * weights[i]!, 0), terms: terms.filter((_, i) => matches[i]! > 0), date: row.date };
  }).filter(row => !terms.length || row.score > 0)
    .sort((a, b) => b.score - a.score || b.date - a.date)
    .slice(0, limit).map(({ record, score, terms }) => ({ record, score, terms }));
}
export function scopedMemories(entries: readonly PersonMemory[], profileId: string): PersonMemory[] {
  const seen = new Set<string>();
  return entries.filter(m => !!m && m.mindprintId === profileId && typeof m.id === "string" &&
    typeof m.ask === "string" && typeof m.learned === "string" && typeof m.at === "string" && !!m.ask.trim())
    .slice().reverse().filter(m => {
      const key = fold(m.ask.trim()) + "\u0000" + fold(m.learned.trim());
      if (seen.has(key)) return false;
      seen.add(key); return true;
    }).reverse();
}
/** Prior replies are conversation context only, never converted into source evidence. */
export function appendPersonMemory(entries: readonly PersonMemory[], next: PersonMemory): PersonMemory[] {
  if (!next.ask.trim() || !next.learned.trim()) return [...entries];
  if (scopedMemories(entries, next.mindprintId).some(m => m.ask === next.ask && m.learned === next.learned)) return [...entries];
  return [...entries, next].slice(-1000);
}
export function recallProfileIndex(mp: Mindprint, entries: readonly PersonMemory[]) {
  const verified = factsOnlyMindprint(withRecoveredEvidence(mp));
  const sources = new Map(verified.sources.map(s => [s.id, s]));
  return {
    evidence: verified.evidence,
    notes: mp.demo ? [] : scopedMemories(entries, mp.id),
    sources: new Set(verified.evidence.map(e => e.sourceId)).size,
    attributed: (e: EvidenceRecord) => {
      const source = sources.get(e.sourceId);
      return !!source && isAttributedSpeech(source, verified) && !e.signals.includes("fact.professional");
    },
  };
}
export type ProfileRecallIndex = ReturnType<typeof recallProfileIndex>;
export function recallProfile(index: ProfileRecallIndex, query: string) {
  return {
    evidence: rankRecall(index.evidence, query, e => [e.rawExcerpt, e.normalizedSignal, e.category, e.sourceName].join(" "), e => e.date, 14),
    notes: rankRecall(index.notes, query, m => m.ask + " " + m.learned, m => m.at, 12),
  };
}
export function profileChatRecall(mp: Mindprint, entries: readonly PersonMemory[], query: string) {
  const index = recallProfileIndex(mp, entries);
  const result = recallProfile(index, query);
  // A broad question with no matching source should still have a small browse context;
  // those fallback records are not described as matching the query.
  const evidence = result.evidence.length ? result.evidence : recallProfile(index, "").evidence.slice(0, 5);
  return {
    evidence: evidence.map(({ record: e }) => ({
      id: e.id.slice(0, 80), rawExcerpt: e.rawExcerpt.slice(0, 700),
      sourceName: e.sourceName.slice(0, 150), sourceUrl: e.sourceUrl?.slice(0, 500),
      confidence: e.confidence, attributed: index.attributed(e),
    })),
    memories: result.notes.map(({ record: m }) => ({ at: m.at, ask: m.ask.slice(0, 300), learned: m.learned.slice(0, 500) })),
  };
}
export function latestRecallQuestion(messages: readonly { role: string; parts: readonly { type: string; text?: unknown }[] }[]): string {
  const last = [...messages].reverse().find(m => m.role === "user");
  return last?.parts.filter(p => p.type === "text" && typeof p.text === "string").map(p => p.text as string).join("").slice(0, 2500) ?? "";
}
