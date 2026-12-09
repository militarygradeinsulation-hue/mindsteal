import type { Mindprint, SourceDocument, EvidenceRecord } from "./types";
import type { Cited, DossierTrait } from "./dossier";
import { isResearchSearchPreview } from "./research-source-provenance";
import { linkedInProfileSlug, linkedInPostBelongsToProfile } from "./public-source-discovery";

export const normalizedText = (s: string) => (s || "").replace(/\s+/g, " ").trim().toLowerCase();
export function hasReportValue(s?: string | null): boolean {
  return !!s?.trim() && !/\b(?:not (?:yet )?(?:provided|found|observed|assessed|established|verified|available|recorded)|insufficient (?:attributable|evidence|information|data)|unknown|undetermined|no (?:clear lean|indicators observed|supporting evidence|attributable evidence)|n\/a)\b/i.test(s);
}
export function isSubstantivePassage(text: string): boolean {
  const s = normalizedText(text);
  return s.length >= 22 && s.length <= 1800 &&
    !/\b(?:request a demo|sign up|log in|login|no credit card|trusted by|frequently asked questions|search for an executive|featured profile|view .*complete .*history|get started to find intros|linkedin refresh|privacy policy|cookie policy|all rights reserved|accept cookies|subscribe to our newsletter|win deals through your network)\b/i.test(s) &&
    !/\b(?:connections|colleagues)\s*\(\d+\)/i.test(s) &&
    !/(?:#{2,}|<script|__NEXT_DATA__|webpackChunk|ytBootstrapConfig|https?:\/\/\S+\s+https?:\/\/)/i.test(text);
}
export function isIdentityBoundSource(source: SourceDocument, subject?: Mindprint["subject"]): boolean {
  if (!source || source.observationType === "inferred" || isResearchSearchPreview(source)) return false;
  if (/review attribution|name \+ author page url match/i.test(source.name)) return false;
  if (subject?.linkedinUrl && source.url) {
    const expected = linkedInProfileSlug(subject.linkedinUrl), actual = linkedInProfileSlug(source.url);
    if (expected && actual && expected !== actual) return false;
  }
  return !!source.text?.trim();
}
export function isAttributedSpeech(source: SourceDocument, subject?: Mindprint["subject"]): boolean {
  if (!isIdentityBoundSource(source, subject)) return false;
  if (source.observationType === "user_provided") return true;
  if (source.type === "linkedin_post" && subject?.linkedinUrl && source.url)
    return linkedInPostBelongsToProfile(source.url, subject.linkedinUrl);
  return source.type === "meeting_transcript" || source.type === "meeting_notes" || source.type === "linkedin_manual";
}
export function eligibleEvidence(mp: Mindprint, records: EvidenceRecord[] = mp.evidence): EvidenceRecord[] {
  const byId = new Map(mp.sources.filter(s => isIdentityBoundSource(s, mp.subject)).map(s => [s.id, s]));
  const seen = new Set<string>();
  return records.flatMap(e => {
    const src = byId.get(e.sourceId);
    const quote = normalizedText(e.rawExcerpt);
    if (!src || e.observationType === "inferred" || !isSubstantivePassage(e.rawExcerpt) ||
        !normalizedText(src.text).includes(quote) || seen.has(quote)) return [];
    seen.add(quote);
    // Third-party descriptions can support documented work, not someone's own voice,
    // private preferences, purchasing intent or an actual decision sequence.
    const signals = isAttributedSpeech(src, mp.subject) || mp.demo ? e.signals :
      e.signals.filter(k => /^(?:think\.(?:operational|systems|outcome|strategic)|exec\.|lead\.(?:team|customer)|change\.positive)/.test(k));
    return signals.length ? [{ ...e, signals }] : [];
  });
}

/** Read-only presentation projection. Original captures and saved records stay intact. */
export function factsOnlyMindprint(mp: Mindprint): Mindprint {
  if (mp.demo) return mp;
  const sources = mp.sources.filter(s => isIdentityBoundSource(s, mp.subject));
  const byUrl = new Map(sources.filter(s => s.url).map(s => [s.url!, s]));
  const verified = (c: Cited) => !!c?.sourceUrl && isSubstantivePassage(c.text) &&
    !!byUrl.get(c.sourceUrl) && normalizedText(byUrl.get(c.sourceUrl)!.text).includes(normalizedText(c.text));
  const contains = (url: string, ...fields: string[]) => {
    const source = byUrl.get(url);
    return !!source && fields.filter(hasReportValue).length > 0 && fields.filter(hasReportValue).every(f => normalizedText(source.text).includes(normalizedText(f)));
  };
  const traits = (items: DossierTrait[] = []) => items.flatMap(t => {
    const evidence = (t.evidence ?? []).filter(verified);
    return hasReportValue(t.label) && hasReportValue(t.explanation) && evidence.length &&
      new Set(evidence.map(c => normalizedText(c.text))).size >= 2 &&
      new Set(evidence.map(c => c.sourceUrl)).size >= 2 ? [{ ...t, evidence }] : [];
  });
  const d = mp.dossier;
  const dossier = d ? {
    ...d, summary: "", location: "", topics: [], mbti: null, mindset: undefined,
    education: d.education.filter(x => hasReportValue(x.school) && contains(x.sourceUrl, x.school)),
    career: d.career.filter(x => hasReportValue(x.organization) && hasReportValue(x.title) && contains(x.sourceUrl, x.organization, x.title)),
    businesses: d.businesses.filter(x => hasReportValue(x.name) && contains(x.sourceUrl, x.name, x.relationship)),
    links: d.links.filter(x => byUrl.has(x.url)),
    sources: d.sources.filter(x => byUrl.has(x.url)),
    // A source-linked interpretation is not a verified private personality fact.
    inferences: [],
    psychology: { overview: "", motivators: [], pressurePoints: [], howToEngage: [],
      workingStyle: traits(d.psychology.workingStyle), decisionStyle: traits(d.psychology.decisionStyle) },
  } : undefined;
  const hasDossier = dossier && (dossier.education.length || dossier.career.length || dossier.businesses.length ||
    dossier.psychology.workingStyle.length || dossier.psychology.decisionStyle.length);
  const graph = mp.researchGraph;
  const facts = graph?.facts.filter(f => verified({ text: f.quote, sourceUrl: f.sourceUrl })) ?? [];
  return { ...mp, sources, evidence: eligibleEvidence(mp), dossier: hasDossier ? dossier : undefined,
    researchGraph: graph && facts.length ? { ...graph, facts } : undefined,
    requestedResearch: mp.requestedResearch?.filter(r => r.findings.length > 0),
  };
}
