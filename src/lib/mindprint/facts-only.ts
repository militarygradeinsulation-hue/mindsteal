import type { Mindprint, SourceDocument, EvidenceRecord } from "./types";
import { supportedInference, inferenceEvidence, type Cited, type DossierTrait } from "./dossier";
import { isResearchSearchPreview } from "./research-source-provenance";
import { linkedInProfileSlug, linkedInPostBelongsToProfile } from "./public-source-discovery";
import { weakSourceAccepted, identityFor, personDataBrokerUrl } from "./identity-resolution";

type IdentityContext = Mindprint | Mindprint["subject"];
const asMindprint = (ctx?: IdentityContext): Mindprint | undefined => ctx && "sources" in ctx ? ctx : undefined;
const asSubject = (ctx?: IdentityContext): Mindprint["subject"] | undefined => ctx && "sources" in ctx ? ctx.subject : ctx;

export const normalizedText = (s: string) => (s || "").replace(/\s+/g, " ").trim().toLowerCase();
export function hasReportValue(s?: string | null): boolean {
  return !!s?.trim() && !/\b(?:not (?:yet )?(?:provided|found|observed|assessed|established|verified|available|recorded)|insufficient (?:attributable|evidence|information|data)|unknown|undetermined|no (?:clear lean|indicators observed|supporting evidence|attributable evidence)|n\/a)\b/i.test(s);
}
/** Identity corroboration applies to a source, not every sentence on its page.
 * Reject consent banners, policy boilerplate and provider fields as evidence.
 * Preserve actual professional discussions of privacy and analytics. */
export function isNonEvidencePageText(text: string): boolean {
  const s = normalizedText(text);
  const plain = s.replace(/[*_]+/g, "");
  if (/^\s*(?:[-•]\s*)?(?:title|company|data build|profile url|contact details|last updated|last verified|source provider|provider record|full name|job title|linkedin url|current employer)\s*:/i.test(plain)) return true;
  if (/\bdata build\s*:\s*\d{4}[-/]\d{2}[-/]\d{2}\b/i.test(plain) ||
      /\b(?:title|job title)\s*:[^.!?]*\bcompany\s*:/i.test(plain)) return true;
  if (/\b(?:strictly necessary cookies|non[- ]necessary cookies|cookie consent|cookie preferences|cookie settings|cookie banner|cookie duration|cookie description)\b/i.test(plain) &&
      /\b(?:website|browser|consent|stored|necessary|settings|accept|reject|opt out|category)\b/i.test(plain) &&
      !/^(?:i|we|our team)\s+(?:built|designed|implemented|tested|evaluated|developed|managed|led|measured)\b/i.test(plain)) return true;
  return /\b(?:cookies?\s+(?:that\s+)?(?:may not be|are|is|will be|can be|are used|are stored)|(?:this|the) category (?:only )?includes cookies|procure user consent|running these cookies|basic functionalities and security features of the website|cookies? (?:on|for) (?:your|our|this|the) website|consent prior to running)\b/i.test(plain)
    && /\b(?:cookie|cookies|consent)\b/i.test(plain);
}
export function isSubstantivePassage(text: string): boolean {
  const s = normalizedText(text);
  return s.length >= 22 && s.length <= 1800 && !isNonEvidencePageText(text) &&
    !/\b(?:request a demo|sign up|log in|login|no credit card|trusted by|frequently asked questions|search for an executive|featured profile|view .*complete .*history|get started to find intros|linkedin refresh|privacy policy|cookie policy|all rights reserved|accept cookies|subscribe to our newsletter|win deals through your network)\b/i.test(s) &&
    !/\b(?:connections|colleagues)\s*\(\d+\)/i.test(s) &&
    !/(?:#{2,}|<script|__NEXT_DATA__|webpackChunk|ytBootstrapConfig|https?:\/\/\S+\s+https?:\/\/)/i.test(text);
}
export function isIdentityBoundSource(source: SourceDocument, ctx?: IdentityContext): boolean {
  const subject = asSubject(ctx);
  if (!source || source.observationType === "inferred" || isResearchSearchPreview(source)) return false;
  if (personDataBrokerUrl(source.url)) return false;
  // Name-in-URL pages are often namesakes. They count only after identity resolution
  // ties them to the subject's employer, role or exact LinkedIn profile.
  if (!weakSourceAccepted(source, asMindprint(ctx))) return false;
  if (subject?.linkedinUrl && source.url) {
    const expected = linkedInProfileSlug(subject.linkedinUrl), actual = linkedInProfileSlug(source.url);
    if (expected && actual && expected !== actual) return false;
  }
  return !!source.text?.trim();
}
/** Enrichment providers return a compiled biography, not a transcript of the subject. */
export function isStructuredProfessionalRecord(source: SourceDocument): boolean {
  return /(?:^|\n)\s*#{1,3}\s*Employment History\s*(?:\n|$)/i.test(source.text) &&
    /(?:\*\*Data build\*\*|#{1,3}\s*Contact details|#{1,3}\s*Skills)/i.test(source.text);
}
/** Concrete work or stated business practices; this does not establish a personal trait. */
export function professionalPassageLabel(text: string): string | null {
  if (!isSubstantivePassage(text) || /\b(?:world-class|our jam|celebrated for)\b/i.test(text)) return null;
  if (/\b(?:roi|return on investment|client.s dollar|cost savings|project delivery|performance targets|budget)\b/i.test(text)) return "Client value and project delivery";
  if (/\b(?:sole owner|became an owner|became the owner|founded|started (?:her|his|their|my|our|the) first|founding principal|joined|grown the firm|under construction|certified as)\b/i.test(text)) return "Business development and ownership";
  if (/\b(?:manag(?:e[sd]?|ing)|coordinat\w*|responsible for|project development|construction administration|oversee\w*|implement\w*|establish\w*|schedul\w*|organi[sz](?:e[sd]?|ing)|prepar\w*|maintain\w*|facilitat\w*|administrat\w*|liais\w*|track\w*|process(?:es|ed|ing)?\s+(?:invoices?|requests?|orders?|documents?|payments?)|arrang\w*|prioriti[sz]\w*|support(?:s|ed|ing)?\s+(?:the|a|executives?|teams?|clients?|customers?|staff|operations)|assist(?:s|ed|ing)?\s+(?:with|in|the|executives?|teams?|clients?|customers?)|work(?:s|ed|ing)?\s+(?:closely|alongside|with|across|on)|handle[sd]?|handling)\b/i.test(text)) return "Documented work and responsibilities";
  if (/\b(?:specializ\w*|collaborat\w*|community based design|community-based design|school districts|educational coordinator|delivers? spaces)\b/i.test(text)) return "Professional focus and practices";
  return null;
}
export function isAttributedSpeech(source: SourceDocument, ctx?: IdentityContext): boolean {
  const subject = asSubject(ctx);
  if (!isIdentityBoundSource(source, ctx) || isStructuredProfessionalRecord(source)) return false;
  if (source.observationType === "user_provided") return true;
  if (source.type === "linkedin_post" && subject?.linkedinUrl && source.url)
    return linkedInPostBelongsToProfile(source.url, subject.linkedinUrl);
  return source.type === "meeting_transcript" || source.type === "meeting_notes" || source.type === "linkedin_manual";
}
export function eligibleEvidence(mp: Mindprint, records: EvidenceRecord[] = mp.evidence): EvidenceRecord[] {
  const byId = new Map(mp.sources.filter(s => isIdentityBoundSource(s, mp)).map(s => [s.id, s]));
  const seen = new Set<string>();
  return records.flatMap(e => {
    const src = byId.get(e.sourceId);
    const quote = normalizedText(e.rawExcerpt);
    if (!src || e.observationType === "inferred" || !isSubstantivePassage(e.rawExcerpt) ||
        !normalizedText(src.text).includes(quote) || seen.has(quote)) return [];
    if (src.type === "enrichment" && !isStructuredProfessionalRecord(src)) return [];
    // The verified capture is authoritative, even for stale saved citation metadata.
    e = { ...e, sourceName: src.name, sourceUrl: src.url, sourceType: src.type, date: src.date };
    if (isStructuredProfessionalRecord(src)) {
      const label = professionalPassageLabel(e.rawExcerpt);
      if (!label) return [];
      seen.add(quote);
      return [{ ...e, normalizedSignal: label, category: "execution" as const, signals: ["fact.professional"] }];
    }
    // Third-party descriptions can support documented work, not someone's own voice,
    // private preferences, purchasing intent or an actual decision sequence.
    // First-person sentences in an identity-bound interview, podcast or video transcript are the
    // subject speaking, so every signal family applies. Third-person descriptions stay limited.
    const interviewVoice = /\b(?:interview|podcast|episode|transcript|keynote|webinar|talk)\b|_transcript$/i.test(src.type + " " + src.name) &&
      /^\s*["“]?(?:I|I'm|I've|I'd|We|We're|We've|My|Our)\b/.test(e.rawExcerpt);
    // Identity-bound sources describe how this person works, so behavioral signal families apply.
    // Communication style, proof preference, trust and emotional-pressure signals still need the person's own voice.
    const signals = isAttributedSpeech(src, mp) || interviewVoice || mp.demo ? e.signals :
      e.signals.filter(k => !/^(?:comm\.|proof\.|trust\.|friction\.|stress\.|emotion\.)/.test(k));
    if (!signals.length) {
      const label = professionalPassageLabel(e.rawExcerpt);
      if (!label) return [];
      seen.add(quote);
      return [{ ...e, normalizedSignal: label, category: "execution" as const, signals: ["fact.professional"] }];
    }
    seen.add(quote);
    return [{ ...e, signals }];
  });
}

/** Canonical form for matching a citation URL to a saved source URL. */
export function canonicalSourceUrl(value: string): string {
  const raw = (value || "").trim();
  const slug = linkedInProfileSlug(raw);
  if (slug) return "linkedin:" + slug;
  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : "https://" + raw);
    u.hash = "";
    for (const key of [...u.searchParams.keys()]) if (/^(utm_|fbclid$|gclid$)/i.test(key)) u.searchParams.delete(key);
    u.searchParams.sort();
    return u.hostname.toLowerCase().replace(/^www\./, "") + u.pathname.replace(/\/+$/, "") + u.search;
  } catch { return raw.toLowerCase(); }
}

/** Read-only presentation projection. Original captures and saved records stay intact. */
export function factsOnlyMindprint(mp: Mindprint): Mindprint {
  if (mp.demo) return mp;
  mp = { ...mp, sources: mp.sources ?? [], evidence: mp.evidence ?? [] };
  const sources = mp.sources.filter(s => isIdentityBoundSource(s, mp));
  // Saved URLs vary (" linkedin.com/in/x", "https://www.linkedin.com/in/x/", "?utm=…"); compare canonically.
  // One URL can hold several saved captures (pasted + public profile): match against all of them.
  const canonMap = new Map<string, SourceDocument>();
  for (const src of sources.filter(s => s.url)) {
    const k = canonicalSourceUrl(src.url!), prev = canonMap.get(k);
    canonMap.set(k, prev ? { ...prev, text: prev.text + "\n\n" + src.text } : src);
  }
  const byUrl = { get: (u?: string) => u ? canonMap.get(canonicalSourceUrl(u)) : undefined, has: (u?: string) => !!u && canonMap.has(canonicalSourceUrl(u)) };
  const verified = (c: Cited) => !!c?.sourceUrl && isSubstantivePassage(c.text) &&
    !!byUrl.get(c.sourceUrl) && normalizedText(byUrl.get(c.sourceUrl)!.text).includes(normalizedText(c.text));
  const contains = (url: string, ...fields: string[]) => {
    const source = byUrl.get(url);
    return !!source && fields.filter(hasReportValue).length > 0 && fields.filter(hasReportValue).every(f => normalizedText(source.text).includes(normalizedText(f)));
  };
  // A trait or hypothesis renders only when at least one verbatim quote is found in an
  // identity-bound source. Interpretation is allowed; uncited interpretation is not.
  const traits = (items: DossierTrait[] = [], minQuotes = 1) => items.flatMap(t => {
    const evidence = (t.evidence ?? []).filter(verified);
    return hasReportValue(t.label) && hasReportValue(t.explanation) &&
      new Set(evidence.map(c => normalizedText(c.text))).size >= minQuotes ? [{ ...t, evidence }] : [];
  });
  const d = mp.dossier;
  const inferences = (d?.inferences ?? []).flatMap(f => {
    const qualified = supportedInference(f, verified);
    return qualified && hasReportValue(qualified.claim) && hasReportValue(qualified.category) ? [qualified] : [];
  }).sort((a, b) => inferenceEvidence(b).documents - inferenceEvidence(a).documents || b.supporting.length - a.supporting.length);
  const psych = d ? {
    workingStyle: traits(d.psychology?.workingStyle), decisionStyle: traits(d.psychology?.decisionStyle),
    motivators: traits(d.psychology?.motivators), pressurePoints: traits(d.psychology?.pressurePoints),
  } : undefined;
  const supported = (psych ? psych.workingStyle.length + psych.decisionStyle.length + psych.motivators.length + psych.pressurePoints.length : 0) + inferences.length;
  const keepList = (xs?: string[]) => (xs ?? []).filter(hasReportValue);
  const mindset = d?.mindset && supported >= 2 ? Object.fromEntries(Object.entries(d.mindset).map(([k, v]) => [k, keepList(v as string[])])) as typeof d.mindset : undefined;
  // Uncited prose (summary, overview, mindset) written from a namesake's page cannot be
  // separated by citation checks. Hide it until a rescan rebuilds the dossier.
  const rejectedUrls = new Set(mp.sources.filter(x => identityFor(mp).rejected.has(x.id)).map(x => x.url).filter(Boolean));
  const contaminated = !!d && (d.sources ?? []).some(x => rejectedUrls.has(x.url));
  const anyText = (v: string) => sources.some(s => normalizedText(s.text).includes(normalizedText(v)));
  const dossier = d && psych ? {
    ...d,
    summary: !contaminated && hasReportValue(d.summary) && sources.length ? d.summary : "",
    location: hasReportValue(d.location) && anyText(d.location) ? d.location : "",
    topics: (d.topics ?? []).filter(t => hasReportValue(t) && anyText(t)),
    mbti: null,
    tones: (d.tones ?? []).filter(t => verified({ text: t.text, sourceUrl: t.sourceUrl })),
    mindset: !contaminated && mindset && Object.values(mindset).some(v => (v as string[]).length) ? mindset : undefined,
    education: (d.education ?? []).filter(x => hasReportValue(x.school) && contains(x.sourceUrl, x.school)),
    career: (d.career ?? []).filter(x => hasReportValue(x.organization) && hasReportValue(x.title) && contains(x.sourceUrl, x.organization, x.title)),
    businesses: (d.businesses ?? []).filter(x => hasReportValue(x.name) && contains(x.sourceUrl, x.name, x.relationship)),
    links: (d.links ?? []).filter(x => byUrl.has(x.url)),
    sources: (d.sources ?? []).filter(x => byUrl.has(x.url)),
    inferences,
    psychology: { ...psych,
      overview: !contaminated && supported && hasReportValue(d.psychology?.overview) ? d.psychology.overview : "",
      howToEngage: !contaminated && supported ? keepList(d.psychology?.howToEngage) : [] },
  } : undefined;
  const hasDossier = dossier && (dossier.education.length || dossier.career.length || dossier.businesses.length || supported);
  const graph = mp.researchGraph;
  const facts = graph?.facts.filter(f => verified({ text: f.quote, sourceUrl: f.sourceUrl })) ?? [];
  return { ...mp, sources, evidence: eligibleEvidence(mp), dossier: hasDossier ? dossier : undefined,
    researchGraph: graph && facts.length ? { ...graph, facts } : undefined,
    requestedResearch: mp.requestedResearch?.filter(r => r.findings.length > 0),
  };
}
