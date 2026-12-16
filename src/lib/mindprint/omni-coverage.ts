/**
 * Omni View evidence coverage: what each screen needs, what this profile has,
 * and the real next step when something is missing.
 *
 * Every number is a count of saved records (identity-bound sources, verbatim
 * quotes, cited hypotheses, dated records, learning-loop entries). Nothing is
 * estimated, and no quote is returned unless it appears word for word in the
 * identity-bound source it is attributed to.
 */
import type { Mindprint, SourceDocument } from "./types";
import type { Model } from "./model";
import { canonicalSourceUrl, factsOnlyMindprint, isAttributedSpeech } from "./facts-only";
import { identityFor } from "./identity-resolution";
import { publishedDate } from "./trail-dating";
import { buildLifeTrail } from "./life-trail";
import { chartDate } from "./date-reconstruction";
import { lineTerms, loopStats } from "./interaction-log";
import type { TrailNote } from "./trail-notes";

export type OmniScreenId = "proof" | "lock" | "brain" | "rehearse" | "arc" | "print" | "lab" | "voice" | "tide" | "mirror";
export type NextStep = "rebuild" | "research" | "trail" | "loop" | "screen";
export type Requirement = { label: string; have: number; need: number };
export type ScreenCoverage = {
  screen: OmniScreenId; ok: boolean; reqs: Requirement[];
  /** Why the screen is empty, in terms of the missing records. Empty when ok. */
  missing: string; steps: NextStep[];
};
export type BankQuote = { id: string; text: string; sourceId: string; host: string; url?: string; name: string; voice: boolean; year?: number; signals: string[] };
export type Coverage = {
  sources: { saved: number; bound: number; namesakes: number; ownVoice: number; dated: number; withText: number };
  quotes: { total: number; ownVoice: number; dated: number };
  hypotheses: { cited: number; drafted: number };
  tones: { cited: number; dated: number };
  traits: { known: number; total: number };
  trail: { dated: number; total: number };
  loop: ReturnType<typeof loopStats>;
  screens: Record<OmniScreenId, ScreenCoverage>;
};

const norm = (s: string) => s.toLowerCase().replace(/[“”"']/g, "").replace(/\s+/g, " ").trim();
const hostOf = (u?: string) => { if (!u) return "saved record"; try { return new URL(/^https?:/i.test(u) ? u : "https://" + u).hostname.replace(/^www\./, ""); } catch { return "saved record"; } };
const yearOf = (d?: string) => { const m = /^(\d{4})/.exec(d ?? ""); return m ? Number(m[1]) : undefined; };

/** Verbatim quotes from identity-bound sources, newest-published first, own voice flagged. */
export function quoteBank(mp: Mindprint, max = 120): BankQuote[] {
  const fm = factsOnlyMindprint(mp);
  const byId = new Map(fm.sources.map(s => [s.id, s]));
  const seen = new Set<string>(), out: BankQuote[] = [];
  for (const e of fm.evidence) {
    const s = byId.get(e.sourceId), text = e.rawExcerpt?.replace(/\s+/g, " ").trim();
    if (!s || !text || text.length < 20) continue;
    const key = norm(text);
    if (seen.has(key) || !norm(s.text).includes(key)) continue;
    seen.add(key);
    out.push({ id: e.id, text, sourceId: s.id, host: hostOf(s.url), url: s.url, name: s.name || hostOf(s.url), voice: isAttributedSpeech(s, fm), year: yearOf(publishedDate(s)?.date), signals: e.signals.filter(x => !x.startsWith("fact.")).slice(0, 6) });
    if (out.length >= max) break;
  }
  return out.sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
}

/** Shared key words between a line and each quote, strongest first. Word overlap only, not a prediction. */
export function matchQuotes(line: string, quotes: BankQuote[], max = 5): { q: BankQuote; shared: string[] }[] {
  const T = new Set(lineTerms(line));
  if (!T.size) return [];
  return quotes.map(q => ({ q, shared: lineTerms(q.text).filter(w => T.has(w)) })).filter(x => x.shared.length > 0)
    .sort((a, b) => b.shared.length - a.shared.length).slice(0, max);
}

/** Average words per sentence, for comparing a draft against their quoted sentences. */
export function sentenceLength(text: string): number {
  const s = text.split(/(?<=[.!?])\s+/).map(x => x.trim()).filter(x => x.split(/\s+/).length >= 2);
  if (!s.length) return 0;
  return Math.round(s.reduce((n, x) => n + x.split(/\s+/).length, 0) / s.length);
}

export function omniCoverage(mp: Mindprint, model: Pick<Model, "spectrum"> | null, notes: TrailNote[] = [], now = new Date()): Coverage {
  const fm = factsOnlyMindprint(mp);
  const saved = mp.sources ?? [];
  const bound = fm.sources;
  const id = identityFor(mp);
  const dated = (s: SourceDocument) => { const y = yearOf(publishedDate(s)?.date); return !!y && y <= now.getFullYear() + 1; };
  const bank = quoteBank(mp, 400);
  const datedUrls = new Set(bound.filter(dated).map(s => s.url && canonicalSourceUrl(s.url)).filter(Boolean));
  const tones = fm.dossier?.tones ?? [];
  const trail = buildLifeTrail(mp, notes).filter(m => m.origin !== "Private entry");
  const trailDated = trail.filter(m => { const y = yearOf(chartDate(m)); return !!y && y <= now.getFullYear() + 1; }).length;
  const cited = fm.dossier?.inferences?.length ?? 0, drafted = mp.dossier?.inferences?.length ?? 0;
  const known = (model?.spectrum ?? []).filter(d => d.claim.evidence.length + d.claim.contradicting.length > 0).length;
  const c = {
    sources: { saved: saved.length, bound: bound.length, namesakes: id.rejected.size, ownVoice: bound.filter(s => isAttributedSpeech(s, fm)).length, dated: bound.filter(dated).length, withText: bound.filter(s => (s.text ?? "").trim().length > 200).length },
    quotes: { total: bank.length, ownVoice: bank.filter(q => q.voice).length, dated: bank.filter(q => q.year).length },
    hypotheses: { cited, drafted },
    tones: { cited: tones.length, dated: tones.filter(t => datedUrls.has(canonicalSourceUrl(t.sourceUrl))).length },
    traits: { known, total: model?.spectrum.length ?? 7 },
    trail: { dated: trailDated, total: trail.length },
    loop: loopStats(mp),
  };
  // Analysis can run on saved text; research is needed when there is too little of it.
  const analyse: NextStep[] = c.sources.withText > 0 ? ["rebuild", "research"] : ["research"];
  const hypMissing = drafted > cited
    ? `Analysis drafted ${drafted} hypotheses, but ${drafted - cited} had no quote found word for word in a source tied to this person, so they are hidden.`
    : c.sources.withText ? `No cited hypotheses yet. ${c.sources.withText} saved source${c.sources.withText === 1 ? " has" : "s have"} enough text for Rebuild analysis to draft them.`
    : "No cited hypotheses, and no saved source has enough text to analyse. Research their own posts, talks or interviews first.";
  const screen = (s: OmniScreenId, reqs: Requirement[], missing: string, steps: NextStep[]): ScreenCoverage => {
    const ok = reqs.every(r => r.have >= r.need);
    return { screen: s, ok, reqs, missing: ok ? "" : missing, steps: ok ? [] : steps };
  };
  const quoteReq = { label: "Verbatim quotes", have: c.quotes.total, need: 1 };
  const screens: Record<OmniScreenId, ScreenCoverage> = {
    proof: screen("proof", [{ label: "Cited claims", have: cited, need: 1 }, quoteReq], hypMissing, analyse),
    lock: screen("lock", [{ label: "Identity-bound sources", have: c.sources.bound, need: 1 }], "No saved source is tied to this person yet.", ["research"]),
    brain: screen("brain", [{ label: "Identity-bound sources", have: c.sources.bound, need: 1 }], "No saved source is tied to this person yet.", ["research"]),
    rehearse: screen("rehearse", [{ label: "Cited hypotheses", have: cited, need: 2 }], hypMissing, analyse),
    lab: screen("lab", [{ label: "Cited hypotheses", have: cited, need: 1 }], hypMissing, [...analyse, "loop"]),
    voice: screen("voice", [{ label: "Cited hypotheses", have: cited, need: 1 }], hypMissing + " Until then, test lines against their own quotes below.", analyse),
    print: screen("print", [{ label: "Traits with cited language", have: known, need: 1 }, { label: "Own-voice quotes", have: c.quotes.ownVoice, need: 1 }],
      c.quotes.ownVoice ? "Their quotes do not yet show a clear communication trait. More of their own writing or interviews would." : "Communication traits need the person's own words (posts, interviews, talks). The saved quotes are all third-party descriptions.", ["research", "rebuild"]),
    mirror: screen("mirror", [{ label: "Traits with cited language", have: known, need: 1 }, { label: "Own-voice quotes", have: c.quotes.ownVoice, need: 1 }],
      "Mirror compares a draft with how they write. It needs their own words first. Until then, compare a draft with their quotes below.", ["research", "rebuild"]),
    tide: screen("tide", [{ label: "Dated quotes", have: Math.max(c.tones.dated, c.quotes.dated), need: 3 }],
      "Tide places quotes by the page's own publication date, never the date it was saved. Fewer than three quotes come from pages that state a date.", ["research", "rebuild"]),
    arc: screen("arc", [{ label: "Dated records", have: trailDated, need: 3 }],
      `${trail.length - trailDated} of ${trail.length} Life Trail records have no date written in a saved source. Date them in Life Trail or research a dated profile.`, ["trail", "research"]),
  };
  return { ...c, screens };
}
