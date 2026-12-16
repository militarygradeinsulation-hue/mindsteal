/**
 * Provenance graph for Omni View "Proof": source → verbatim quote → claim.
 *
 * Built only from the facts-only projection, then checked again here: a quote
 * must match a saved source by canonical URL and appear verbatim in its text,
 * and a claim with no surviving quote is dropped. Nothing is inferred, so the
 * graph can never show a claim without its citation.
 */
import type { Cited, DossierTrait, Inference } from "./dossier";
import type { Mindprint, SourceDocument } from "./types";
import { canonicalSourceUrl, factsOnlyMindprint } from "./facts-only";
import { calibration, hypothesisKey, learnedView } from "./learning";

export type ProofSource = { id: string; host: string; url: string; name: string; type: string; date: string; quotes: number };
export type ProofQuote = { id: string; text: string; sourceId: string };
export type ProofClaim = {
  id: string; key: string; code: string; kind: "hypothesis" | "trait"; category: string; claim: string;
  /** 0-100, learning-loop adjusted for hypotheses, stated confidence for traits. */
  p: number; basis?: string; prediction?: string; quoteIds: string[];
  loop: { tried: number; landed: number; missed: number; confirmed: number; refuted: number };
};
export type ProofGraph = { sources: ProofSource[]; quotes: ProofQuote[]; claims: ProofClaim[]; contradicted: number };

const norm = (s: string) => s.toLowerCase().replace(/[“”"']/g, "").replace(/\s+/g, " ").trim();
const hostOf = (u: string) => { try { return new URL(/^https?:/i.test(u) ? u : "https://" + u).hostname.replace(/^www\./, ""); } catch { return "saved record"; } };
const pct = (p: number) => Math.max(0, Math.min(100, Math.round(p > 1 ? p : p * 100)));

/** `inferred` marks a quote shown as the basis of an inferred value (see omni-infer.ts), not a confirmed claim. */
export type CitedQuote = { text: string; host: string; url?: string; name: string; code?: string; claim?: string; inferred?: boolean };
/** The claim's first bound quote with the source it was found in, verbatim. Null when the graph has none. */
export function citedQuote(graph: ProofGraph | null, claim: ProofClaim | undefined): CitedQuote | null {
  if (!graph || !claim) return null;
  for (const id of claim.quoteIds) {
    const q = graph.quotes.find(x => x.id === id), s = q && graph.sources.find(x => x.id === q.sourceId);
    if (q && s) return { text: q.text, host: s.host, url: s.url, name: s.name, code: claim.code, claim: claim.claim };
  }
  return null;
}

export function provenanceGraph(mp: Mindprint, all: Mindprint[] = [mp], maxClaims = 14): ProofGraph | null {
  const fm = factsOnlyMindprint(mp);
  const byUrl = new Map<string, SourceDocument[]>();
  for (const s of fm.sources ?? []) if (s.url) { const k = canonicalSourceUrl(s.url); byUrl.set(k, [...(byUrl.get(k) ?? []), s]); }
  const sources = new Map<string, ProofSource>(), quotes = new Map<string, ProofQuote>();
  /** Returns the quote id when the citation is verbatim in a saved source with that URL. */
  const bind = (c: Cited): string | null => {
    if (!c?.text || !c.sourceUrl) return null;
    const k = canonicalSourceUrl(c.sourceUrl), docs = byUrl.get(k);
    const t = norm(c.text);
    if (!docs || t.length < 12 || !docs.some(d => norm(d.text).includes(t))) return null;
    const doc = docs[0];
    if (!sources.has(k)) sources.set(k, { id: "s" + sources.size, host: hostOf(doc.url!), url: doc.url!, name: doc.name || hostOf(doc.url!), type: doc.type, date: doc.date, quotes: 0 });
    const src = sources.get(k)!, qk = k + "|" + t;
    if (!quotes.has(qk)) { quotes.set(qk, { id: "q" + quotes.size, text: c.text.replace(/\s+/g, " ").trim(), sourceId: src.id }); src.quotes++; }
    return quotes.get(qk)!.id;
  };
  const inter = mp.interactions ?? [];
  const loopFor = (key: string) => {
    const lines = inter.filter(i => i.hypothesisKeys?.includes(key));
    const outs = (mp.predictionOutcomes ?? []).filter(o => o.key === key);
    return { tried: lines.length, landed: lines.filter(i => i.result === "landed").length, missed: lines.filter(i => i.result === "missed").length,
      confirmed: outs.filter(o => o.result === "confirmed").length, refuted: outs.filter(o => o.result === "refuted").length };
  };
  const claims: ProofClaim[] = [];
  const cal = calibration(all);
  let contradicted = 0;
  (fm.dossier?.inferences ?? []).forEach((f: Inference) => {
    if (claims.length >= maxClaims) return;
    const ids = [...new Set(f.supporting.map(bind).filter((x): x is string => !!x))].slice(0, 4);
    if (!ids.length) return;
    if (f.contradicting?.length) contradicted++;
    const key = hypothesisKey(f), v = learnedView(f, mp, cal);
    claims.push({ id: "c" + claims.length, key, code: "H-" + String(claims.length + 1).padStart(2, "0"), kind: "hypothesis", category: f.category, claim: f.claim,
      p: v.pct, basis: f.basis, prediction: f.prediction, quoteIds: ids, loop: loopFor(key) });
  });
  const psych = fm.dossier?.psychology;
  const traitGroups: [string, DossierTrait[] | undefined][] = [["working style", psych?.workingStyle], ["decision style", psych?.decisionStyle], ["motivator", psych?.motivators], ["pressure point", psych?.pressurePoints]];
  let t = 0;
  for (const [category, list] of traitGroups) for (const tr of list ?? []) {
    if (claims.length >= maxClaims) break;
    const ids = [...new Set(tr.evidence.map(bind).filter((x): x is string => !!x))].slice(0, 4);
    if (!ids.length) continue;
    const key = "t:" + hypothesisKey({ category, claim: tr.label });
    claims.push({ id: "c" + claims.length, key, code: "T-" + String(++t).padStart(2, "0"), kind: "trait", category, claim: tr.label + (tr.explanation ? ": " + tr.explanation : ""),
      p: pct(tr.confidence), quoteIds: ids, loop: { tried: 0, landed: 0, missed: 0, confirmed: 0, refuted: 0 } });
  }
  if (!claims.length) return null;
  // Keep only quotes and sources a claim actually uses.
  const used = new Set(claims.flatMap(c => c.quoteIds));
  const q = [...quotes.values()].filter(x => used.has(x.id));
  const srcs = [...sources.values()].map(s => ({ ...s, quotes: q.filter(x => x.sourceId === s.id).length })).filter(s => s.quotes > 0);
  return { sources: srcs.sort((a, b) => b.quotes - a.quotes), quotes: q, claims, contradicted };
}
