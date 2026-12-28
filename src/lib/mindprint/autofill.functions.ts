import { reviewDiscoveryEvidence, withThinkingCoreSystem } from "../aetheris/thinking-core";
import { isSubstantivePassage } from "./facts-only";
import { scoreInference } from "./learning";
import { MINDPRINT_TEXT_AI_MODEL } from "./ai-model";
import { createServerFn, createServerOnlyFn } from "@tanstack/react-start";

// Shared research helpers run outside handlers; keep the session read server-only.
const currentGateUser = createServerOnlyFn(async () => (await import("../gate.server")).getGateUser());
import { discoverLinkedInFootprint, discoverProfessionalSources } from "./professional-source-search.server";
import { discoverCompetitiveLandscape, unavailableCompetitiveLandscape } from "./competitor-research.server";
import type { CompetitiveLandscape } from "./types";
import { z } from "zod";
import { supportedInference, type Dossier, type Cited } from "./dossier";
import { linkedInProfileSlug } from "./public-source-discovery";
import { completeTruncatedName, exactProfileName } from "./linkedin-profile-evidence";
import { buildBalancedDossierCorpus } from "./balanced-dossier-corpus";
import { readDossierResponse, normalizeDossierResponse } from "./dossier-response.server";
import { factualDossier } from "./professional-facts";
import { mergeDossierBackground } from "./dossier-merge";
import {
  createPublicResearchProviderState, fullTextResearchEnabled, publicResearchSearchConfigured, publicResearchProviderSummary, searchPublicResearch,
  searchExactLinkedInIdentityFallback,
  readableResearchPage as readablePage,
  retrievePublicResearchPage, retrievePublicResearchText,
  type PublicResearchHit as Hit, type PublicResearchProviderState,
} from "./public-research-provider.server";
import { publicResearchUrl, fallbackResearchExcerpt, simplifySlugDerivedName, usableCompany, type ResearchDocument } from "./research-attribution";
import { parseHeadlineRoleCompany, roleCompanyFromProfileText } from "./linkedin-headline";
import { triagePublicSources } from "./auto-source-triage";
import { researchDocumentKind } from "./research-source-kind";
import { requestedResearchInput } from "./requested-research";
import type { ResearchGraphResult } from "./scrapegraph-evidence";
import { extractResearchGraph } from "./scrapegraph-bridge.server";
import { cachedPublicPage, savePublicPage } from "./research-cache.server";


/** Hosts Firecrawl refuses with "we do not support this site" (403). */
const unreadableSocialHost = (url: string): boolean => {
  try { return /(^|\.)(linkedin\.com|facebook\.com|fb\.com|instagram\.com|tiktok\.com)$/i.test(new URL(url).hostname); }
  catch { return false; }
};
import { identityNameUsable, resultMentionsFullName, platformForPublicUrl, type SearchCandidate } from "./public-search-candidates";

export type AutofillSource = { url: string; title: string; kind: "linkedin" | "linkedin_connector" | "linkedin_post" | "company_bio" | "article" | "website" | "podcast_transcript" | "video_transcript" | "x_post"; excerpts: string[]; evidenceClass?: "page" | "search_excerpt" };
export type AutofillResult = {
  ok: boolean; error?: string;
  name: string; role: string; company: string; headline: string; about: string;
  posts: string[]; sources: AutofillSource[]; searched: number; dossier: Dossier | null;
  /** Search suggestions needing human identity confirmation: never analyzed as subject evidence. */
  candidates?: SearchCandidate[];
  /** Source-verified extracted facts. Runs beside, not instead of, Mindprint synthesis. */
  graphEvidence?: ResearchGraphResult;
  researchStats?: { discovered: number; attributed: number; forReview: number; analyzed: number; queries: number; autoAdded?: number; excluded?: number; retrieved?: number; inaccessible?: number; attempted?: number; searchExcerpts?: number; cacheHits?: number; cacheWrites?: number; extractorConfigured?: boolean; providerSummary?: ReturnType<typeof publicResearchProviderSummary>; analysisStatus?: "complete" | "source_only" | "no_full_pages" | "not_configured" | "credits_exhausted" | "rate_limited" | "failed"; };
  /** Public headshot from the exact LinkedIn profile, when LinkedIn exposes one. */
  photoUrl: string | null;
  /** The employer and source-linked competitors are researched separately from the person. */
  competitiveLandscape?: CompetitiveLandscape;
  /** Candidate/evidence review only; does not establish independent corroboration. */
  thinkingCore?: ReturnType<typeof reviewDiscoveryEvidence>;
};

const empty = (error: string, searched = 0): AutofillResult => ({ ok: false, error, name: "", role: "", company: "", headline: "", about: "", posts: [], sources: [], searched, dossier: null, photoUrl: null });

/** All inputs must already refer to the submitted exact profile. */
const richestProfilePage = (...pages: (Hit | null | undefined)[]): Hit | undefined =>
  pages.reduce<Hit | undefined>((best, page) => page && readablePage(page) &&
    (page.markdown!.length > (best?.markdown?.length ?? -1)) ? page : best, undefined);

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const GENERIC_IDENTITY_TITLE_PREFIXES = new Set(["meet", "about", "team", "profile", "speaker", "author", "contact", "our"]);
function nameFromExactLinkedInReference(hit: Hit, slug: string): string {
  if (!slug || linkedInProfileSlug(hit.url)) return "";
  const markdown = hit.markdown?.trim() ?? "";
  if (!markdown) return "";
  const linkedInNeedle = "linkedin.com/in/" + slug.toLowerCase();
  const normalizedLinks = markdown.toLowerCase().replace(/https?:\/\/(?:www\.)?/g, "");
  if (!normalizedLinks.includes(linkedInNeedle)) return "";
  const candidate = exactProfileName(hit.title ?? "", "");
  if (!identityNameUsable(candidate)) return "";
  const first = candidate.split(/\s+/)[0]?.toLowerCase() ?? "";
  if (GENERIC_IDENTITY_TITLE_PREFIXES.has(first)) return "";
  // Require the page body itself to name the same person as its title. The
  // exact LinkedIn link plus the repeated displayed name is stronger than a
  // search snippet and avoids turning an arbitrary handle into an identity.
  if (!(" " + norm(markdown) + " ").includes(" " + norm(candidate) + " ")) return "";
  return candidate;
}
const str = { type: "string" } as const;
const cited = { type: "array", items: { type: "object", additionalProperties: false, required: ["text", "source"], properties: { text: str, source: { type: "integer" } } } } as const;
const trait = { type: "array", items: { type: "object", additionalProperties: false, required: ["label", "explanation", "confidence", "evidence"], properties: { label: str, explanation: str, confidence: { type: "integer" }, evidence: cited } } } as const;
const obj = (props: Record<string, unknown>) => ({ type: "object", additionalProperties: false, required: Object.keys(props), properties: props });
const arr = (items: unknown) => ({ type: "array", items });

const SCHEMA = obj({
  name: str, role: str, company: str, headline: str, about: str, location: str, summary: str,
  posts: arr(str),
  education: arr(obj({ school: str, detail: str, years: str, source: { type: "integer" } })),
  career: arr(obj({ organization: str, title: str, years: str, source: { type: "integer" } })),
  businesses: arr(obj({ name: str, relationship: str, description: str, url: str, source: { type: "integer" } })),
  links: arr(obj({ platform: str, url: str, note: str })),
  topics: arr(str),
  psychology: obj({ overview: str, motivators: trait, workingStyle: trait, decisionStyle: trait, pressurePoints: trait, howToEngage: arr(str) }),
  mbti: obj({
    type: str, confidence: { type: "integer" },
    letters: arr(obj({ axis: { type: "string", enum: ["E/I", "S/N", "T/F", "J/P"] }, letter: str, lean: { type: "integer" }, confidence: { type: "integer" }, explanation: str, evidence: cited })),
  }),
  inferences: arr(obj({ category: str, claim: str, probability: { type: "integer" }, basis: { type: "string", enum: ["direct", "triangulated", "extrapolated"] }, reasoning: str, chain: arr(str), supporting: cited, contradicting: cited, wouldChangeIf: str, prediction: str, individuation: { type: "integer" } })),
  mindset: obj({ coreBeliefs: arr(str), mentalModels: arr(str), valuesHierarchy: arr(str), vocabulary: arr(str), communicationRules: arr(str), decisionHeuristics: arr(str), persuadedBy: arr(str), turnedOffBy: arr(str) }),
  tones: arr(obj({ text: str, source: { type: "integer" }, tone: { type: "string", enum: ["pride", "drive", "warmth", "caution", "frustration", "neutral"] }, valence: { type: "integer" }, arousal: { type: "integer" }, dominance: { type: "integer" }, target: { type: "string", enum: ["event", "person", "thing", "self", "none"] }, stance: { type: "string", enum: ["pleased", "displeased", "approve", "disapprove", "like", "dislike", "none"] }, words: str })),
  sources: arr(obj({ index: { type: "integer" }, kind: { type: "string", enum: ["linkedin", "company_bio", "article", "website", "podcast_transcript", "video_transcript", "x_post", "irrelevant"] }, excerpts: arr(str) })),
});

type Raw = {
  name: string; role: string; company: string; headline: string; about: string; location: string; summary: string; posts: string[];
  education: { school: string; detail: string; years: string; source: number }[];
  career: { organization: string; title: string; years: string; source: number }[];
  businesses: { name: string; relationship: string; description: string; url: string; source: number }[];
  links: { platform: string; url: string; note: string }[]; topics: string[];
  psychology: { overview: string; howToEngage: string[] } & Record<"motivators" | "workingStyle" | "decisionStyle" | "pressurePoints", { label: string; explanation: string; confidence: number; evidence: { text: string; source: number }[] }[]>;
  mbti: { type: string; confidence: number; letters: { axis: "E/I" | "S/N" | "T/F" | "J/P"; letter: string; lean: number; confidence: number; explanation: string; evidence: { text: string; source: number }[] }[] };
  sources: { index: number; kind: AutofillSource["kind"] | "irrelevant"; excerpts: string[] }[];
  inferences: { category: string; claim: string; probability: number; basis: "direct" | "triangulated" | "extrapolated"; reasoning: string; chain: string[]; supporting: { text: string; source: number }[]; contradicting: { text: string; source: number }[]; wouldChangeIf: string; prediction: string; individuation: number }[];
  mindset: import("./dossier").MindsetProfile;
  tones: { text: string; source: number; tone: import("./dossier").ToneRead["tone"]; valence: number; arousal: number; dominance: number; target: import("./dossier").ToneRead["target"]; stance: import("./dossier").ToneRead["stance"]; words: string }[];
};

async function extract(docs: { url: string; title: string; text: string; attribution?: string }[], url: string, apiKey: string): Promise<Raw> {
  const corpus = buildBalancedDossierCorpus(docs);
  const instructions = `You are a meticulous professional-intelligence investigator building a dossier on the professional identified by this public research reference: ${url}.\nInvestigate the corroborated professional footprint beyond LinkedIn. An article ABOUT a person is not necessarily written BY them. Distinguish reported biography from direct authored language. NAME_AND_COMPANY and NAME_AND_URL are contextual matches, not proof of authorship; never quote their text as the subject's own words unless explicitly attributed in the page.\nInclude sourced projects, works, articles, business roles, interviews and career chronology. Do not infer private psychological conditions, diagnoses or vulnerabilities.
Sources labelled "Provider record" contain third-party enrichment records. They can support documented professional facts. Their "About" section and headline are the person's own LinkedIn self-description: you may interpret them for how the person thinks, works and presents themselves, cite them verbatim, and build hypotheses on them, but do not call them posts.
Sources labelled "SEARCH_EXCERPT_FACTS_ONLY" are search-result title/snippet text retained because the underlying page was blocked. They may support identity, role, employer, career, education, and other explicit professional facts only. NEVER use them for psychology, MBTI, mindset, communication style, decision style, motivators, pressure points, authored posts, or behavioral quotes.
Work like a detective: cross-reference every source, discard sources about a different person with the same name (mark them "irrelevant"), and connect clues (employers, schools, ventures, handles, recurring themes).

Fill EVERY field you can support from the sources:
- Identity: name, current role, company, headline, location (city/region only if stated).
- summary: a 3-5 sentence investigator's read of who they are professionally and how they operate. State facts plainly. Never write that something was "not found", "unknown" or "insufficient"; leave it out.
- education: every school/program mentioned. career: every role/employer with years. businesses: companies they founded, own, advise, invest in or sit on boards of, with website URL if present.
- links: every profile or site that belongs to them (LinkedIn, X/Twitter, YouTube, podcast, GitHub, Medium, Substack, Bluesky, personal site, company site, Instagram/TikTok if professional). Only URLs that appear in the sources.
- topics: recurring professional themes they talk about.
- psychology: describe HOW THEY THINK AND OPERATE, not that "signals exist". overview = 4-6 sentences a reader could act on: how they approach problems, what they optimize for, how they work with people, how they communicate, what pace they move at. Traits (motivators, workingStyle, decisionStyle, pressurePoints) each name a concrete pattern, explain it in plain language, and cite one or more verbatim passages. howToEngage = specific, practical moves that follow from the cited patterns. Leave out any trait you cannot cite.
- mbti: leave letters empty and type blank; no forced personality typing.
- inferences: cited hypotheses about how they think, decide, communicate and work, for the owner to test in real interactions. When the sources allow, give 4-10; return [] if nothing is supported. For a direct finding, cite a verbatim passage that actually states it. For a triangulated interpretation, require different substantive passages from at least two distinct documents that agree; include contradictory passages if present. Use categories tied to observed work: Thinking style, Decision style, Communication, Operating rhythm, Motivators, Trust and proof, Likely friction. Never infer private preferences, interests outside work, health, vulnerabilities or personal life. probability: 50-90, how strongly the cited text supports the claim (more agreeing passages and documents = higher; one passage = at most 70). prediction: one observable professional behaviour in a meeting, email or post that would confirm it (for example "asks for the number before the story"). individuation: 0-100, how specific this is to them versus true of anyone in the same role. Each claim must be followed by its exact supporting text and the reasoning that connects that text to the claim. Omit any inference with missing, unrelated or conflicting support rather than inventing certainty.
- mindset: a portable model of how they think: coreBeliefs, mentalModels, valuesHierarchy, vocabulary (their actual recurring words and phrases), communicationRules, decisionHeuristics, persuadedBy, turnedOffBy. Base each item on the cited sources; leave an array empty if nothing supports it.
- tones: up to 24 quotes that are the subject's OWN words (first person, or explicitly attributed to them), copied VERBATIM, each with the source index. Label the tone of the public words only: pride (a win or achievement named), drive (pushing for a next result), warmth (credit or thanks to people), caution (warning against risk or change), frustration (calling out waste or failure), or neutral when no tone is clear. Most professional quotes are neutral; say so. Appraisal: target = what the reaction is about (event, person, thing, self, none) and stance (pleased/displeased about an event, approve/disapprove of a person's action, like/dislike a thing, none). Scores: valence -100..100, arousal 0..100 (calm to charged), dominance 0..100 (yielding to in control). words = the shortest exact phrase inside the quote that carries the tone. Never infer private feelings, mood, mental state or health; never label sarcasm you cannot see in the words.
- posts: verbatim things they wrote or said. about: verbatim bio text.
- sources: for each source index, kind and up to 5 verbatim excerpts showing how they communicate or decide.

HARD RULES: Every quote/evidence text must be copied VERBATIM from the numbered source it cites. Never invent facts; use "" or [] when unknown. Never infer or mention health, mental-health diagnoses, religion, politics, ethnicity, sexual orientation, family, or other sensitive traits. Keep the whole response under 5000 words.`;
  // Deep analysis is optional. Bound the entire model stream so a stalled
  // gateway cannot leave the person scanner spinning indefinitely.
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 30000);
  try {
  const r = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
    signal: abort.signal,
    method: "POST",
    headers: { "Content-Type": "application/json", "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "fetch" },
    body: JSON.stringify({
      model: MINDPRINT_TEXT_AI_MODEL, stream: true, store: false,
      reasoning: { effort: "low", summary: "auto" }, include: ["reasoning.encrypted_content"],
      instructions: withThinkingCoreSystem(withThinkingCoreSystem(instructions, "discovery"), "mindprint"), input: corpus,
      text: { format: { type: "json_schema", name: "dossier", strict: true, schema: SCHEMA } },
    }),
  });
  if (!r.ok || !r.body) {
    const t = await r.text();
    console.error(`AI gateway [${r.status}]: ${t.slice(0, 500)}`);
    throw new Error(r.status === 402 ? "AI credits are used up. Add credits in Settings → Plans & credits." : r.status === 429 ? "Too many requests right now. Try again in a minute." : `AI analysis failed (${r.status}).`);
  }
  return normalizeDossierResponse(await readDossierResponse(r), docs.length) as Raw;
  } finally { clearTimeout(timer); }
}

/** Keep a tone read only when its quote is verbatim in the cited saved source and its
 * carrying words are inside that quote. Scores are clamped. Uncited reads are dropped. */
function citedTones(rows: Raw["tones"] | undefined, docs: { url: string; text: string }[]): import("./dossier").ToneRead[] {
  const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(Number.isFinite(n) ? n : 0)));
  const docNorm = docs.map(d => norm(d.text)), seen = new Set<string>();
  return (rows ?? []).flatMap(t => {
    const q = norm(t.text);
    if (!isSubstantivePassage(t.text) || q.length < 20 || seen.has(q)) return [];
    const j = docNorm[t.source]?.includes(q) ? t.source : docNorm.findIndex(d => d.includes(q));
    if (j < 0 || !docs[j]) return [];
    const words = t.words && norm(t.text).includes(norm(t.words)) ? t.words.slice(0, 160) : "";
    if (t.tone !== "neutral" && !words) return [];
    seen.add(q);
    return [{ text: t.text.slice(0, 600), sourceUrl: docs[j]!.url, tone: t.tone, valence: clamp(t.valence, -100, 100), arousal: clamp(t.arousal, 0, 100), dominance: clamp(t.dominance, 0, 100), target: t.target, stance: t.stance, words }];
  }).slice(0, 24);
}

/**
 * Rebuild "how they think and operate" from text already saved on a Mindprint.
 * One AI call, zero scraping or search credits. Used for profiles whose first scan
 * timed out, ran before the hypothesis prompt, or mixed namesakes.
 */
export const rebuildDossierFromSources = createServerFn({ method: "POST" })
  .inputValidator((data) => z.object({
    name: z.string().trim().min(2).max(140),
    linkedinUrl: z.string().trim().max(500).optional().default(""),
    sources: z.array(z.object({ url: z.string().trim().max(700), title: z.string().trim().max(240), text: z.string().max(24000) })).min(1).max(35),
  }).parse(data))
  .handler(async ({ data }): Promise<{ ok: boolean; dossier?: Dossier; error?: string }> => {
    const { getGateUser } = await import("../gate.server");
    if (!(await getGateUser())) return { ok: false, error: "Unlock your workspace first." };
    const aiKey = process.env["LOVABLE_API_KEY"];
    if (!aiKey) return { ok: false, error: "AI analysis is not configured." };
    const docs = data.sources.filter(d => d.text.trim().length >= 80).map(d => ({ url: d.url, title: d.title, text: d.text }));
    if (!docs.length) return { ok: false, error: "No saved source text is long enough to analyze." };
    try {
      const x = await extract(docs, data.linkedinUrl || data.name, aiKey);
      const docNorm = docs.map(d => norm(d.text));
      const cite = (ev: { text: string; source: number }[]): Cited[] => ev.flatMap(e => {
        const ok = (i: number) => isSubstantivePassage(e.text) && !!docNorm[i]?.includes(norm(e.text));
        const j = ok(e.source) ? e.source : docNorm.findIndex((_, k) => ok(k));
        return j >= 0 ? [{ text: e.text, sourceUrl: docs[j]!.url }] : [];
      });
      const traits = (ts: Raw["psychology"]["motivators"]) => ts.map(t => ({ ...t, confidence: Math.max(0, Math.min(90, t.confidence)), evidence: cite(t.evidence) })).filter(t => t.evidence.length >= 1);
      const irrelevant = new Set(x.sources.filter(s => s.kind === "irrelevant").map(s => s.index));
      const urlOf = (i: number) => docs[i]?.url ?? "";
      const dossier: Dossier = {
        generatedAt: new Date().toISOString(), summary: x.summary, location: x.location,
        education: x.education.filter(e => e.school && !irrelevant.has(e.source)).map(e => ({ school: e.school, detail: e.detail, years: e.years, sourceUrl: urlOf(e.source) })),
        career: x.career.filter(c => c.organization && !irrelevant.has(c.source)).map(c => ({ organization: c.organization, title: c.title, years: c.years, sourceUrl: urlOf(c.source) })),
        businesses: x.businesses.filter(b => b.name && !irrelevant.has(b.source)).map(b => ({ name: b.name, relationship: b.relationship, description: b.description, url: docs.some(d => d.text.includes(b.url)) ? b.url : "", sourceUrl: urlOf(b.source) })),
        links: x.links.filter(l => l.url && docs.some(d => d.url === l.url || d.text.includes(l.url))),
        topics: x.topics.slice(0, 12),
        psychology: { overview: x.psychology.overview, motivators: traits(x.psychology.motivators), workingStyle: traits(x.psychology.workingStyle), decisionStyle: traits(x.psychology.decisionStyle), pressurePoints: traits(x.psychology.pressurePoints), howToEngage: x.psychology.howToEngage },
        mbti: null,
        sources: docs.filter((_, i) => !irrelevant.has(i)).map(d => ({ url: d.url, title: d.title, kind: "" })),
        searchedPages: docs.length,
        inferences: (x.inferences ?? []).flatMap(f => {
          const supporting = cite(f.supporting), contradicting = cite(f.contradicting);
          const qualified = supportedInference({ ...f, supporting, contradicting });
          return qualified ? [{ ...qualified, probability: scoreInference(f, qualified.supporting.length, qualified.contradicting.length) }] : [];
        }).sort((a, b) => b.supporting.length - a.supporting.length),
        mindset: x.mindset,
        tones: citedTones(x.tones, docs),
      };
      return { ok: true, dossier };
    } catch (e) {
      const message = e instanceof Error ? e.message : "";
      return { ok: false, error: message.includes("credits") ? "AI credits are used up." : message.includes("Too many") ? "Too many requests. Try again in a minute." : "Analysis did not complete. Try again." };
    }
  });

/** Research a known professional even when no LinkedIn URL exists. */
/** Research only a confirmed employer when a user runs a manual source scan.
 * This avoids unrelated-person discovery and uses no additional page scrape. */
export const researchCompanyCompetitors = createServerFn({ method: "POST" })
  .inputValidator((data) => z.object({ company: z.string().trim().max(140) }).parse(data))
  .handler(async ({ data }): Promise<CompetitiveLandscape> => {
    const { getGateUser } = await import("../gate.server");
    if (!(await getGateUser())) return unavailableCompetitiveLandscape(data.company);
    if (!usableCompany(data.company)) return unavailableCompetitiveLandscape(data.company, "company_unresolved");
    try { return await discoverCompetitiveLandscape(data.company, createPublicResearchProviderState()); }
    catch { return unavailableCompetitiveLandscape(data.company); }
  });

/** Targeted research is a separate, cited appendix. It must never be treated
 * as evidence about a person's traits or silently merged into their dossier. */
export const researchRequestedPublicTopic = createServerFn({ method: "POST" })
  .inputValidator((data) => requestedResearchInput.parse(data))
  .handler(async ({ data }): Promise<{ ok: boolean; findings: { title: string; url: string; excerpt: string }[]; error?: string }> => {
    const { getGateUser } = await import("../gate.server");
    if (!(await getGateUser())) return { ok: false, findings: [], error: "Unlock your workspace to research public sources." };
    if (!usableCompany(data.company)) return { ok: false, findings: [], error: "Confirm the employer before researching this topic." };
    const provider = createPublicResearchProviderState();
    try {
      const hits = await searchPublicResearch(`"${data.company}" ${data.request}`, provider, 8, false);
      const identity = data.company.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      const normalized = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      const findings = hits.flatMap(hit => {
        const url = publicResearchUrl(hit.url);
        const snippet = (hit.description || hit.markdown || "").trim().slice(0, 650);
        const body = normalized([hit.title, snippet].join(" "));
        if (!url?.startsWith("https://") || !snippet || !body.includes(identity)) return [];
        return [{ title: (hit.title || new URL(url).hostname).slice(0, 160), url, excerpt: snippet }];
      });
      return { ok: true, findings: [...new Map(findings.map(hit => [hit.url, hit])).values()].slice(0, 5) };
    } catch {
      return { ok: false, findings: [], error: "Research provider unavailable. Saved findings remain unchanged." };
    }
  });

export const autoResearchPerson = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({
    url: z.string().trim().max(500).optional().default(""),
    name: z.string().trim().max(120).optional().default(""),
    company: z.string().trim().max(120).optional().default(""),
    role: z.string().trim().max(120).optional().default(""),
    forceRefresh: z.boolean().optional().default(false),
    /** Explicit second stage after the bounded first research pass. */
    deepResearch: z.boolean().optional().default(false),
    savedPreviews: z.array(z.object({
      url: z.string().trim().max(700),
      title: z.string().trim().max(180),
      excerpt: z.string().trim().max(480),
    })).max(8).optional().default([]),
  }).parse(d))
  .handler(async ({ data }): Promise<AutofillResult> => {
    const { getGateUser } = await import("../gate.server");
    if (!(await getGateUser())) return empty("Unlock your workspace to use public research.");
    // Return verified person sources before the optional multi-query
    // competitor search. The UI has a separate endpoint for company research.
    return runPublicSourceEnrichment(data.url, { name: data.name, company: data.company, role: data.role }, createPublicResearchProviderState({ fullText: true, quick: !data.forceRefresh && !data.deepResearch }), { forceRefresh: data.forceRefresh, savedPreviews: data.savedPreviews, skipCompetitors: true, quickResearch: !data.forceRefresh && !data.deepResearch });
  });

export const autofillFromLinkedIn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({
    url: z.string().trim().min(1).max(500).transform((u) => (/^https?:\/\//i.test(u) ? u : `https://${u.replace(/^\/+/, "")}`)),
    name: z.string().trim().max(120).optional(),
    company: z.string().trim().max(120).optional(),
    role: z.string().trim().max(120).optional(),
  }).parse(d))
  .handler(async ({ data }): Promise<AutofillResult> => {
    const { getGateUser } = await import("../gate.server");
    if (!(await getGateUser())) return empty("Unlock your workspace to use this scan. Public previews are available on the homepage.");
    return runPublicSourceEnrichment(data.url, { name: data.name, company: data.company, role: data.role });
  });

export type SavedSearchPreview = { url: string; title: string; excerpt: string };

/** Server-only source enrichment shared with the public self-scan funnel. */
async function runFirecrawlEnrichment(inputUrl: string, hint: { name?: string; company?: string; role?: string } = {}, providerState?: PublicResearchProviderState, options: { forceRefresh?: boolean; savedPreviews?: SavedSearchPreview[]; quickResearch?: boolean } = {}): Promise<AutofillResult> {
    const data = { url: /^(?:www\.)?linkedin\.com\/in\//i.test(inputUrl.trim()) ? "https://" + inputUrl.trim() : inputUrl.trim() };
    const ring = providerState ?? createPublicResearchProviderState(); const aiKey = process.env["LOVABLE_API_KEY"];
    // Persistent public-source cache is used only for unlocked workspaces.
    // An explicit research refresh discovers new sources, while recently verified page text is reused.
    const cacheOwner = await currentGateUser().catch(() => null);
    let cacheHits = 0;
    let cacheWrites = 0;
    const retrieveWithMemory = async (pageUrl: string): Promise<string | null> => {
      const safe = publicResearchUrl(pageUrl);
      if (!safe || new URL(safe).protocol !== "https:") return null;
      // Reuse unexpired, previously verified publisher text, including during deep research.
      const cached = await cachedPublicPage(cacheOwner, safe);
      if (cached) { cacheHits += 1; return cached; }
      const text = await retrievePublicResearchText(safe, ring);
      if (text && cacheOwner) { await savePublicPage(cacheOwner, safe, text); cacheWrites += 1; }
      if (text) return text;
      if (cached) cacheHits += 1;
      return cached;

    };
    // The built-in and keyless readers are independent of paid search credentials.
    const keylessEnabled = process.env.MINDPRINT_FREE_LANES !== "off" && (process.env.NODE_ENV !== "test" || process.env.MINDPRINT_FREE_LANES === "on");
    const extractorConfigured = publicResearchSearchConfigured(ring) || keylessEnabled;
    const slug = linkedInProfileSlug(data.url) ?? "";
    const providerFailure = (error: string, attempted = 0, queries = 0): AutofillResult => ({
      ...empty(error), researchStats: { discovered: 0, attributed: 0, forReview: 0, analyzed: 0, queries,
        attempted, retrieved: 0, inaccessible: attempted, extractorConfigured,
        providerSummary: publicResearchProviderSummary(ring) },
    });
    if (!extractorConfigured && !options.savedPreviews?.length) return providerFailure(
      "Public discovery is disabled. Enable keyless research or connect a public search provider.");
    // LinkedIn may block direct scraping, so use Lovable/Firecrawl search as
    // the primary identity/discovery layer and treat direct profile retrieval
    // as supplemental evidence only.
    if (slug) data.url = "https://www.linkedin.com/in/" + slug;
    const slugName = simplifySlugDerivedName(slug.replace(/-[0-9a-f]{5,}$/i, "").replace(/[-_]+/g, " ").replace(/\d+/g, "").trim());
    const suppliedName = identityNameUsable(hint.name ?? "") ? hint.name!.trim() : "";
    const suppliedCompany = (hint.company ?? "").trim();
    const suppliedRole = (hint.role ?? "").trim();
    const profileReadEnabled = !!slug && !options.quickResearch && process.env.LINKEDIN_PROFILE_ENRICHMENT !== "off";
    // When both a usable name and company are already supplied, start broad
    // discovery in parallel with LinkedIn footprint lookup instead of waiting
    // for footprint queries to finish first.
    // The initial scan already has a trustworthy user-entered full name.
    // Discover public source candidates alongside the LinkedIn footprint,
    // instead of spending another sequential search round on the same name.
    const earlyDiscoveryPromise = !slug && suppliedName && (options.quickResearch || usableCompany(suppliedCompany) || suppliedRole)
      ? discoverProfessionalSources(simplifySlugDerivedName(suppliedName), suppliedCompany, ring, suppliedRole, options.quickResearch ? 6 : 23).catch(() => ({
          hits: [] as Hit[], requests: 0, provider: "none" as const,
        }))
      : null;
    const [directProfile, footprint] = await Promise.all([
      // One bounded attempt: refused for free (0 credits) without an
      // enrichment provider, and never disables the key. Identity still
      // comes from the search footprint when it fails.
      // The LinkedIn URL is an identity/search seed. Direct profile
      // enrichment is never attempted or required; indexed results suffice.
      // Paid enrichment is opt-in only (LINKEDIN_PROFILE_ENRICHMENT=on).
      profileReadEnabled ? retrievePublicResearchPage(data.url, ring)
        : Promise.resolve(null as Awaited<ReturnType<typeof retrievePublicResearchPage>>),
      slug ? discoverLinkedInFootprint(slug, ring, options.quickResearch ? 1 : 2).catch(() => ({ hits: [] as Hit[], requests: 0, provider: "none" as const }))
        : Promise.resolve({ hits: [] as Hit[], requests: 0, provider: "none" as const }),
    ]);
    let identityQueries = footprint.requests;
    let exactIdentityHit: Hit | null = slug
      ? footprint.hits.find(hit => linkedInProfileSlug(hit.url) === slug) ?? null
      : null;
    // Free identity anchor: the indexed LinkedIn title from a keyless web search.
    // It supplies the real employer before any paid rescue or broad research.
    if (slug && !exactIdentityHit && keylessEnabled) {
      const { freeExactLinkedInListing } = await import("./free-search-lanes.server");
      exactIdentityHit = await freeExactLinkedInListing(slug).catch(() => null);
    }
    let identityName = suppliedName ||
      exactProfileName(exactIdentityHit?.title, exactIdentityHit?.markdown || exactIdentityHit?.description) ||
      exactProfileName(directProfile?.title, directProfile?.markdown) || "";

    // If the exact LinkedIn result exposes only an opaque handle, an external
    // page that literally links to that profile can resolve the displayed
    // identity without guessing.
    if (slug && !identityNameUsable(identityName)) {
      const names = Array.from(new Set(footprint.hits
        .map(hit => nameFromExactLinkedInReference(hit, slug))
        .filter(identityNameUsable)));
      if (names.length === 1) identityName = names[0]!;
    }
    // A Perplexity search can return 200/empty even when Firecrawl indexes the
    // exact supplied LinkedIn profile. Before showing "full name not found",
    // try ONE bounded Firecrawl search for that literal URL. This does not
    // enable paid profile enrichment or search for unrelated namesakes.
    if (slug && !identityNameUsable(identityName) &&
        ![directProfile, exactIdentityHit].some(page => page && readablePage(page))) {
      const rescue = await searchExactLinkedInIdentityFallback(slug, ring);
      identityQueries += rescue.requests;
      const identified = rescue.hits.map(hit => ({
        hit, name: exactProfileName(hit.title, hit.markdown || hit.description),
      })).find(item => identityNameUsable(item.name));
      if (identified) {
        identityName = identified.name;
        const previous = exactIdentityHit;
        exactIdentityHit = previous && (previous.markdown?.length ?? 0) > (identified.hit.markdown?.length ?? 0)
          ? { ...previous, title: identified.hit.title, description: identified.hit.description || previous.description }
          : identified.hit;
      }
    }
    if (!suppliedName && identityName) identityName = completeTruncatedName(identityName, slug);
    identityName ||= identityNameUsable(slugName) ? slugName : "";
    // A LinkedIn slug such as lisa-a-broderick must not force searches for
    // the exact phrase "Lisa A Broderick" when authored bios use "Lisa Broderick".
    const person = simplifySlugDerivedName(identityName);
    let company = (hint.company ?? "").trim();
    let titleResolvedRole = "";
    const identityTitle = (exactIdentityHit?.title || directProfile?.title || "").replace(/\|\s*LinkedIn.*$/i, "");
    const identityParts = identityTitle.split(/\s[-–|]\s/).map(v => v.trim()).filter(Boolean);
    const identityTail = identityParts.slice(1).join(" - ");
    // "CEO at X", "Founder of X", "CEO ~ X is a ..." headlines.
    const headline = parseHeadlineRoleCompany(identityTail);
    titleResolvedRole = headline.role || suppliedRole;
    if (!company) company = headline.company;
    // The retrieved profile body usually states the employer even when the indexed title does not.
    // Without it, name + employer pages (articles, firm site, podcasts) can never attach.
    if (!company || !titleResolvedRole) {
      const body = roleCompanyFromProfileText(directProfile?.markdown || exactIdentityHit?.markdown || "");
      if (!company && usableCompany(body.company)) company = body.company;
      if (!titleResolvedRole && body.role) titleResolvedRole = body.role;
    }
    // Identity is anchored only by a user-typed name, the exact profile in the
    // search index, a readable exact profile, or an external page linking that
    // exact profile. A name guessed from the URL slug alone is not an anchor.
    const identityAnchored = !!suppliedName || !!exactIdentityHit ||
      !!(directProfile && readablePage(directProfile)) ||
      (!!slug && footprint.hits.some(hit => identityNameUsable(nameFromExactLinkedInReference(hit, slug))));
    // An exact identity search may return the full profile after direct
    // retrieval returned a preview. Preserve that body even without a name.
    const resolvedProfile = richestProfilePage(directProfile, exactIdentityHit);
    if (!identityNameUsable(person)) {
      // The exact page is attributable even when it lacks a parsable title or
      // H1. Keep that evidence without inventing a name or broadening research
      // to another person; a later user-supplied name can unlock discovery.
      const profile = resolvedProfile;
      const text = profile?.markdown?.trim() ?? "";
      if (slug && profile && readablePage(profile)) return {
        ok: true, name: "", role: "", company, headline: "", about: "", posts: [],
        sources: [{ url: data.url, title: "Public LinkedIn excerpt: " + (profile?.title || "LinkedIn profile"),
          kind: "linkedin", excerpts: [text.slice(0, 24000)] }],
        searched: 1, dossier: factualDossier([{ url: data.url, title: profile.title, text }]),
        photoUrl: profile.photoUrl ?? directProfile?.photoUrl ?? exactIdentityHit?.photoUrl ?? null, candidates: [],
        researchStats: { discovered: 1, attributed: 1, forReview: 0, analyzed: 0,
          queries: identityQueries, autoAdded: 1, excluded: 0, attempted: Number(profileReadEnabled),
          retrieved: Number(!!directProfile), inaccessible: Number(profileReadEnabled && !directProfile), extractorConfigured,
          providerSummary: publicResearchProviderSummary(ring) },
      };
      return providerFailure("Public search results did not show this person's full name. Add their name and company to research the right person; no unrelated identities were assumed.", 0, identityQueries);
    }

    // A common name guessed from the URL slug with no employer cannot tell one
    // person from another. Reading dozens of pages about namesakes spends
    // credits and can never attach anything, so stop and ask for the company.
    if (slug && !identityAnchored && !usableCompany(company) && !suppliedRole) {
      return providerFailure("The exact LinkedIn profile for \"" + person + "\" was not verified by available public search results. Add the company or role to narrow the search. No unrelated profiles were attached.", 0, identityQueries);
    }

    const t0 = Date.now();
    // Keep the entire scan on the same Lovable-managed Firecrawl credential
    // state: profile footprint first, then broad name/company research (or reuse
    // the parallel discovery promise when name+company were supplied upfront).
    const discovery = earlyDiscoveryPromise
      ? await earlyDiscoveryPromise
      : await discoverProfessionalSources(person, company, ring, titleResolvedRole, options.quickResearch ? 6 : 23).catch(() => ({
          hits: [], requests: 0, provider: "none" as const,
        }));
    const exactListing = exactIdentityHit ??
      (slug ? footprint.hits.find(hit => linkedInProfileSlug(hit.url) === slug) : undefined) ??
      (slug ? discovery.hits.find(hit => linkedInProfileSlug(hit.url) === slug) : undefined);
    const profilePage = richestProfilePage(resolvedProfile, exactListing);
    const profileHit: Hit | undefined = slug ? {
      ...(profilePage ?? exactListing), url: data.url,
      title: profilePage?.title || exactProfileName(exactListing?.title, profilePage?.markdown) || "LinkedIn profile",
      // Do not prepend a stale search snippet to a complete retrieved body.
      description: profilePage ? "" : exactListing?.description,
    } : undefined;
    const liHits: Hit[] = profileHit ? [profileHit] : [];
    const own = profileHit;
    const parts = (own?.title ?? "").replace(/\|\s*LinkedIn.*/i, "")
      .split(/\s[-–|]\s/).map(v => v.trim()).filter(Boolean);
    const searchName = person;
    console.log("[autofill] Lovable/Firecrawl discovery " + (Date.now() - t0) + "ms, footprintHits=" + footprint.hits.length + ", broadHits=" + discovery.hits.length + ", queries=" + (footprint.requests + discovery.requests));
    // Retry known preview-only URLs even when search no longer returns them.
    // A URL remains only a candidate until a reader returns a real page body
    // and the existing identity attribution checks accept it.
    const retryHits: Hit[] = (options.savedPreviews ?? []).slice(0, 8).flatMap(saved => {
      const url = publicResearchUrl(saved.url);
      if (!url || !url.startsWith("https://") || unreadableSocialHost(url)) return [];
      return [{ url, title: saved.title.replace(/^Search result corroboration:\s*/i, "").slice(0, 170),
        description: saved.excerpt.slice(0, 480) }];
    });
    const { personDataBrokerUrl } = await import("./identity-resolution");
    const allHits = [
      ...liHits,
      ...retryHits,
      ...footprint.hits,
      ...discovery.hits,
    ].filter(hit => !personDataBrokerUrl(hit.url)).map(hit => {
      // Keep the richest validated exact-profile body. A provider can return a
      // short preview while a search scrape has the complete career history.
      // Rejected login/error pages remain inaccessible candidates.
      if (directProfile && linkedInProfileSlug(hit.url) === slug) {
        return readablePage(hit) && hit.markdown!.length > directProfile.markdown!.length
          ? { ...hit, url: data.url, description: "" } : profileHit!;
      }
      if (slug && linkedInProfileSlug(hit.url) === slug && readablePage(hit))
        return { ...hit, url: data.url, description: "" };
      return hit.markdown && !readablePage(hit) ? { ...hit, markdown: undefined } : hit;
    });
    // Auto-retrieve and attach strongly attributed public pages. Ambiguous
    // and inaccessible links are not loaded into the person's Mindprint.
    let profileAttemptCountedByTriage = false;
    let triage = await triagePublicSources({
      hits: allHits, linkedinUrl: data.url, name: searchName, company,
      retrieve: pageUrl => {
        if (slug && linkedInProfileSlug(pageUrl) === slug) {
          // Reuse the bounded attempt above instead of fetching a failed
          // profile twice in the same scan.
          profileAttemptCountedByTriage = true;
          return Promise.resolve(directProfile?.markdown ?? null);
        }
        // The shared retrieval provider now invokes the free public reader
        // first, then Firecrawl only when the reader cannot obtain usable text.
        // A second free-reader call here duplicated timeouts and diagnostics.
        return retrieveWithMemory(pageUrl);
      },
      // Firecrawl refuses LinkedIn and major social pages; the exact profile
      // above is reused, other social posts keep only their search preview.
      skipRetrieval: pageUrl => unreadableSocialHost(pageUrl) &&
        // When optional direct LinkedIn retrieval is OFF, the exact profile
        // is a search/identity seed, not a page-read attempt. Previously it
        // silently consumed one of 20 retrieval slots and counted as failed.
        (!profileReadEnabled || !(slug && linkedInProfileSlug(pageUrl) === slug)),
      // Expand free/cached page coverage; the provider retains its paid-call ceilings.
      budget: options.quickResearch ? 8 : 20, maxDocs: 22, concurrency: options.quickResearch ? 4 : 5,
    });
    // A healthy search engine can return only LinkedIn listings or a compiled
    // profile, leaving no independent publisher text. On a deep scan, try narrowly
    // scoped alternate-index queries for independent professional sources.
    // The existing provider cap, attribution and evidence checks still apply.
    if (fullTextResearchEnabled(ring) && !options.quickResearch && slug && identityAnchored &&
        !triage.accepted.some(doc => doc.evidenceClass === "page" && doc.attribution !== "exact_linkedin")) {
      const safeName = searchName.replace(/["<>\\]/g, " ").trim().slice(0, 120);
      const safeCompany = company.replace(/["<>\\]/g, " ").trim().slice(0, 120);
      const identity = '"' + safeName + '"' + (usableCompany(safeCompany) ? ' "' + safeCompany + '"' : "");
      const queries = [
        identity + " professional biography interview podcast article speaker -site:linkedin.com",
      ];
      const alternative = (await Promise.all(queries.map(query =>
        searchPublicResearch(query, ring, 6, false, true).catch(() => [] as Hit[])
      ))).flat().filter(hit => !unreadableSocialHost(hit.url));
      identityQueries += queries.length;
      const previouslyExamined = new Set(allHits.map(hit => publicResearchUrl(hit.url)));
      const newHits = alternative.filter(hit => !previouslyExamined.has(publicResearchUrl(hit.url)));
      if (newHits.length) {
        const recovered = await triagePublicSources({
          hits: [...liHits, ...newHits.map(hit => hit.markdown && !readablePage(hit)
            ? { ...hit, markdown: undefined } : hit)],
          linkedinUrl: data.url, name: searchName, company,
          retrieve: retrieveWithMemory, budget: 4, maxDocs: 22, concurrency: 2,
          skipRetrieval: unreadableSocialHost,
        });
        const accepted = [...new Map([...triage.accepted, ...recovered.accepted]
          .map(doc => [doc.url, doc])).values()];
        triage = {
          ...triage, accepted,
          review: [...new Map([...triage.review, ...recovered.review]
            .map(hit => [hit.url, hit])).values()].filter(hit => !accepted.some(doc => doc.url === hit.url)).slice(0, 6),
          examined: triage.examined + newHits.length,
          autoAdded: accepted.length,
          retrieved: triage.retrieved + recovered.retrieved,
          attempted: triage.attempted + recovered.attempted,
          inaccessible: triage.inaccessible + recovered.inaccessible,
          searchExcerpts: accepted.filter(doc => doc.evidenceClass === "search_excerpt").length,
        };
      }
    }
    // Name-in-URL directory pages about namesakes must not reach synthesis.
    {
      const { namesakeWeakPages } = await import("./identity-resolution");
      const strong = triage.accepted.filter(d => d.attribution !== "name_and_url").map(d => d.text.slice(0, 6000)).join(" ");
      const drop = namesakeWeakPages(searchName, company, triage.accepted.filter(d => d.attribution === "name_and_url"),
        { slug: slug || undefined, text: [titleResolvedRole || suppliedRole, strong].filter(Boolean).join(" ") });
      if (drop.size) {
        const accepted = triage.accepted.filter(d => !drop.has(d.url));
        triage = { ...triage, accepted, autoAdded: accepted.length, excluded: triage.excluded + drop.size };
      }
    }
    const candidates: SearchCandidate[] = triage.review
      .filter(h => resultMentionsFullName(h, searchName) && !!publicResearchUrl(h.url))
      .map(h => ({
        url: publicResearchUrl(h.url)!,
        title: (h.title || "Uncertain public page").slice(0, 160),
        snippet: (h.description || "").slice(0, 300),
        platform: platformForPublicUrl(h.url) || "Web",
        provider: "firecrawl" as const,
        identityStatus: "unverified" as const,
      }));
    const docs = triage.accepted.map(d => ({
      url: d.url, title: d.title, text: d.text,
      attribution: d.evidenceClass === "search_excerpt" ? "search_excerpt" : d.attribution,
      sourceAttribution: d.attribution, score: d.score, evidenceClass: d.evidenceClass ?? "page",
    }));
    const stats = {
      discovered: triage.examined,
      attributed: docs.length,
      forReview: candidates.length,
      analyzed: docs.length,
      queries: discovery.requests + identityQueries,
      autoAdded: triage.autoAdded,
      excluded: triage.excluded,
      retrieved: triage.retrieved + Number(!!directProfile && !profileAttemptCountedByTriage),
      inaccessible: triage.inaccessible + Number(profileReadEnabled && !directProfile && !profileAttemptCountedByTriage),
      attempted: triage.attempted + Number(profileReadEnabled && !profileAttemptCountedByTriage),
      searchExcerpts: triage.searchExcerpts,
      cacheHits, cacheWrites,
      extractorConfigured,
      providerSummary: publicResearchProviderSummary(ring),
    };
    console.log("[autofill] automatic source triage", JSON.stringify(stats));
    // Retain actual excerpts when structured synthesis is unavailable. Source
    // titles disclose how the page was associated with the subject.
    const asSource = (doc: ResearchDocument): AutofillSource => ({
      url: doc.url,
      title: (doc.evidenceClass === "search_excerpt" ? "Search result corroboration: " :
        doc.attribution === "name_and_company"
        ? "Name + company corroborated: " : doc.attribution === "name_and_url"
        ? "Name + author page URL match (review attribution): "
        : doc.attribution === "links_exact_linkedin"
          ? "Exact-profile-linked page: " : "Public LinkedIn excerpt: ") + doc.title,
      kind: researchDocumentKind(doc),
      excerpts: [fallbackResearchExcerpt(doc)], evidenceClass: doc.evidenceClass ?? "page",
    });
    const attributedSources = triage.accepted.map(asSource);
    // Literal fallback is limited to the exact submitted profile. Broader
    // biographies still use the historical attributed AI extraction path.
    const exactFactDocs = slug ? docs.filter(doc => linkedInProfileSlug(doc.url) === slug) : [];
    const recoveredDossier = factualDossier(exactFactDocs);
    // Reuse validated profile metadata already returned by the allowed provider.
    // A scan never performs a second page request just to look for a headshot.
    const photoUrl = directProfile?.photoUrl ?? exactListing?.photoUrl ??
      (slug ? allHits.find(hit => linkedInProfileSlug(hit.url) === slug && hit.photoUrl)?.photoUrl : null) ?? null;
    const rawRole = parts[1] || titleResolvedRole || "";
    const roleCompany = /^(.*?)\s+(?:@|at)\s+(.+)$/i.exec(rawRole);
    const resolvedRole = (roleCompany?.[1] || rawRole).trim();
    if (!company && roleCompany?.[2]) company = roleCompany[2].trim();
    // Never label a fallback based on snippets as a successful deep analysis.
    // The status is safe to show in the UI; provider credentials and raw errors remain server-side.
    type AnalysisStatus = NonNullable<NonNullable<AutofillResult["researchStats"]>["analysisStatus"]>;
    const concise = (analysisStatus: AnalysisStatus = "no_full_pages"): AutofillResult => ({
      ok: true, name: searchName, role: resolvedRole, company,
      headline: own?.title || exactIdentityHit?.title || "", about: "", posts: [],
      searched: triage.examined, dossier: recoveredDossier, photoUrl,
      sources: attributedSources, candidates, graphEvidence, researchStats: { ...stats, analysisStatus },
    });
    const fullPageEvidence = docs.filter(doc => doc.evidenceClass !== "search_excerpt");
    // Optional open-source ScrapeGraphAI runs only on already accepted pages.
    // The zero-cost local extractor remains active without Python or Ollama.
    const graphEvidence = await extractResearchGraph(fullPageEvidence.map(doc => ({
      url: doc.url, title: doc.title, text: doc.text, evidenceClass: doc.evidenceClass,
    })));

    // First pass is source-first and bounded. A full dossier can be requested
    // explicitly via Sync & Research Again; it must not hold the first usable
    // Mindprint behind a long AI stream or optional competitor searches.
    if (options.quickResearch && fullPageEvidence.length) return concise("source_only");
    if (!docs.length || !aiKey || !fullPageEvidence.length) return concise(!fullPageEvidence.length ? "no_full_pages" : "not_configured");

    try {
      const t1 = Date.now();
      const x = await extract(docs, data.url, aiKey);
      console.log(`[autofill] ai ${Date.now() - t1}ms docs=${docs.length} photo=${!!photoUrl}`);
      const docNorm = docs.map((d) => norm(d.text));
      const allText = docNorm.join(" ");
      const behavioralText = docs.filter(d => d.evidenceClass !== "search_excerpt").map(d => norm(d.text)).join(" ");
      const inDoc = (q: string, i: number) => isSubstantivePassage(q) &&
        docs[i]?.evidenceClass !== "search_excerpt" && !!docNorm[i]?.includes(norm(q));
      const real = (q: string) => isSubstantivePassage(q) && behavioralText.includes(norm(q));
      const urlOf = (i: number) => docs[i]?.url ?? "";
      // Verify each quote against its cited source, falling back to any retrieved source.
      const cite = (ev: { text: string; source: number }[]): Cited[] => ev.flatMap((e) => {
        if (inDoc(e.text, e.source)) return [{ text: e.text, sourceUrl: urlOf(e.source) }];
        const j = docNorm.findIndex((_, k) => inDoc(e.text, k));
        return j >= 0 ? [{ text: e.text, sourceUrl: urlOf(j) }] : [];
      });
      const traits = (ts: Raw["psychology"]["motivators"]) => ts.map((t) => ({ ...t, confidence: Math.max(0, Math.min(90, t.confidence)), evidence: cite(t.evidence) })).filter(t => t.evidence.length >= 1);
      const knownUrls = new Set(docs.map((d) => d.url));
      const linkOk = (u: string) => !!u && (knownUrls.has(u) || allText.includes(norm(u).slice(0, 60)) || docs.some((d) => d.text.includes(u)));

      const irrelevant = new Set(x.sources.filter((s) => s.kind === "irrelevant").map((s) => s.index));
      const sources: AutofillSource[] = x.sources
        .filter((s) => docs[s.index] && s.kind !== "irrelevant")
        .map((s) => ({ url: docs[s.index].url, title: asSource({ ...docs[s.index], attribution: docs[s.index].sourceAttribution } as ResearchDocument).title,
          kind: asSource({ ...docs[s.index], attribution: docs[s.index].sourceAttribution } as ResearchDocument).kind,
          // Keep the full bounded source first; clients retain only the first
          // few excerpts. Selected quotes supplement, never replace, its text.
          excerpts: [...asSource({ ...docs[s.index], attribution: docs[s.index].sourceAttribution } as ResearchDocument).excerpts, ...s.excerpts.filter((q) => inDoc(q, s.index))],
          evidenceClass: docs[s.index].evidenceClass as "page" | "search_excerpt" }))
        .filter((s) => s.excerpts.length);

      const letters = x.mbti.letters.filter((l) => l.axis.split("/").includes(l.letter.trim().toUpperCase())).map((l) => ({ ...l, lean: Math.max(50, Math.min(100, l.lean)), confidence: Math.max(0, Math.min(85, l.confidence)), evidence: cite(l.evidence) }));
      // Overall confidence is capped by the weakest supported letter and by evidence volume.
      const evCount = letters.reduce((s, l) => s + l.evidence.length, 0);
      const mbtiConf = letters.length === 4 ? Math.round(Math.min(x.mbti.confidence, ...letters.map((l) => l.confidence), 30 + evCount * 5, 75)) : 0;

      const dossier: Dossier = {
        generatedAt: new Date().toISOString(),
        summary: x.summary, location: x.location,
        education: x.education.filter((e) => e.school && !irrelevant.has(e.source)).map((e) => ({ school: e.school, detail: e.detail, years: e.years, sourceUrl: urlOf(e.source) })),
        career: x.career.filter((c) => c.organization && !irrelevant.has(c.source)).map((c) => ({ organization: c.organization, title: c.title, years: c.years, sourceUrl: urlOf(c.source) })),
        businesses: x.businesses.filter((b) => b.name && !irrelevant.has(b.source)).map((b) => ({ name: b.name, relationship: b.relationship, description: b.description, url: linkOk(b.url) ? b.url : "", sourceUrl: urlOf(b.source) })),
        links: [...(slug ? [{ platform: "LinkedIn", url: data.url, note: "Provided" }] : []), ...x.links.filter((l) => linkOk(l.url) && !/linkedin\.com\/in\//i.test(l.url))],
        topics: x.topics.slice(0, 12),
        psychology: { overview: x.psychology.overview, motivators: traits(x.psychology.motivators), workingStyle: traits(x.psychology.workingStyle), decisionStyle: traits(x.psychology.decisionStyle), pressurePoints: traits(x.psychology.pressurePoints), howToEngage: x.psychology.howToEngage },
        mbti: letters.length === 4 ? { type: letters.map((l) => l.letter).join(""), confidence: mbtiConf, letters, caveat: "Estimated from public professional communication only. Not a validated assessment; people often present differently at work than elsewhere." } : null,
        sources: docs.filter((_, i) => !irrelevant.has(i)).map((d) => ({ url: d.url, title: d.title, kind: "" })),
        searchedPages: docs.length,
        inferences: (x.inferences ?? []).flatMap((f) => {
          const supporting = cite(f.supporting), contradicting = cite(f.contradicting);
          const qualified = supportedInference({ ...f, supporting, contradicting });
          return qualified ? [{ ...qualified, probability: scoreInference(f, qualified.supporting.length, qualified.contradicting.length) }] : [];
        }).sort((a, b) => b.supporting.length - a.supporting.length),
        mindset: x.mindset,
        tones: citedTones(x.tones, docs),
      };
      const subject = { name: searchName, linkedinUrl: data.url };
      const supportedRecovery = factualDossier(exactFactDocs.filter(doc => !irrelevant.has(docs.indexOf(doc))));
      const completeDossier = mergeDossierBackground(supportedRecovery, dossier, {
        previousSubject: subject, incomingSubject: subject,
      }) ?? dossier;
      // AI source selection may omit the true profile even when public search
      // returned it. Retain the attributed snippet; never synthesize one.
      // Preserve the verified LinkedIn excerpt AND separately attributable
      // professional webpages, even if the structured AI model omits them.
      // Keep every corroborated source even when AI source selection omits it.
      // Each fallback is literal retrieved text with its attribution label.
      for (const [index, attributed] of attributedSources.entries()) {
        // The research graph is built from the identity-checked retrieved
        // page corpus. AI may omit a page from its limited synthesis output,
        // or mark a true interview "irrelevant" despite triage attribution.
        // Keep only pages with an independently verified source quote if
        // the AI flags them as irrelevant. This resolves the graph-vs-form
        // mismatch without overriding a negative identity judgment for pages
        // that have no matching quoted evidence.
        if (irrelevant.has(index) &&
          (attributed.evidenceClass !== "page" ||
            !graphEvidence.facts.some(fact => fact.sourceUrl === attributed.url)))
          continue;
        if (!sources.some(src => src.url === attributed.url)) sources.push(attributed);
      }
      if (!sources.length) return concise();
      return { ok: true, name: x.name || searchName, role: x.role, company: x.company || company, headline: x.headline, about: real(x.about) ? x.about : "", posts: x.posts.filter(real), sources, searched: triage.examined, dossier: completeDossier, photoUrl, candidates, graphEvidence, researchStats: { ...stats, analysisStatus: "complete" } };
    } catch (e) {
      console.error("[autofill] source enrichment unavailable:", e instanceof Error ? e.message : "unknown error");
      const message = e instanceof Error ? e.message : "";
      return concise(message.includes("AI credits are used up") ? "credits_exhausted"
        : message.includes("Too many requests") ? "rate_limited" : "failed");
    }
  }


/** A single web-source pipeline: Perplexity discovery, public reader,
 * Firecrawl fallback and Scrape.do fallback. No structured third-party LinkedIn API.
 */
export async function runPublicSourceEnrichment(
  inputUrl: string,
  hint: { name?: string; company?: string; role?: string } = {},
  providerState?: PublicResearchProviderState,
  options: { forceRefresh?: boolean; savedPreviews?: SavedSearchPreview[]; skipCompetitors?: boolean; quickResearch?: boolean } = {},
): Promise<AutofillResult> {
  // Use the same bounded public-search provider as the professional scan.
  // Do not turn company-market results into evidence about the individual.
  const state = providerState ?? createPublicResearchProviderState();
  const rawResult = await runFirecrawlEnrichment(inputUrl, hint, state, options);
  const result = { ...rawResult, thinkingCore: reviewDiscoveryEvidence(rawResult.sources ?? []) };
  if (!result.ok) return result;
  const employer = usableCompany(result.company) ? result.company.trim()
    : usableCompany(hint.company || "") ? hint.company!.trim() : "";
  if (options.skipCompetitors) return result;
  if (!employer || !result.sources.length) {
    return { ...result, competitiveLandscape: unavailableCompetitiveLandscape(employer, "company_unresolved") };
  }
  try {
    const competitiveLandscape = await discoverCompetitiveLandscape(employer, state);
    return { ...result, competitiveLandscape };
  } catch (error) {
    console.error("[autofill] competitor research failed:", error instanceof Error ? error.message : "unknown");
    return { ...result, competitiveLandscape: unavailableCompetitiveLandscape(employer) };
  }
}


/**
 * Bounded one-click public page extraction through the shared provider chain.
 * Personal and Lovable-managed credentials remain on the server.
 * Returned text is unverified until the reviewer confirms identity and authorship.
 */
export type CandidateTextResult = { ok: boolean; text: string; error?: string };
export const fetchPublicCandidateText = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ url: z.string().trim().url().max(700) }).parse(d))
  .handler(async ({ data }): Promise<CandidateTextResult> => {
    const { getGateUser } = await import("../gate.server");
    if (!(await getGateUser())) return { ok: false, text: "", error: "Unlock Mindprint before retrieving source content." };
    if (!publicResearchUrl(data.url)) return { ok: false, text: "", error: "Review requires a public website or social profile. Private-network and malformed links are blocked." };
    const safe = new URL(data.url);
    if (safe.protocol !== "https:" || safe.username || safe.password || safe.port)
      return { ok: false, text: "", error: "A public HTTPS profile URL is required." };
    const text = await retrievePublicResearchText(safe.href, createPublicResearchProviderState());
    return text ? { ok: true, text: text.slice(0, 24000) }
      : { ok: false, text: "", error: "This public page could not be retrieved from the available providers. Open the original source and paste its attributable text." };
  });
