import { createServerFn } from "@tanstack/react-start";
import { discoverFreeProfessionalSources, freeDiscoveryConfigured, resolveLinkedInPublicIdentity } from "./free-first-discovery.server";
import { aetherisCrawlText } from "./aetheris-crawl.server";
import { readPublicPageFallback, validReaderText } from "./public-reader.server";
import { z } from "zod";
import type { Dossier, Cited } from "./dossier";
import { fetchLinkedInPhoto } from "./photo.functions";
import { linkedInProfileSlug } from "./public-source-discovery";
import { exactProfileName, sourceTextForExtraction } from "./linkedin-profile-evidence";
import { publicResearchUrl, fallbackResearchExcerpt, simplifySlugDerivedName, type ResearchDocument } from "./research-attribution";
import { triagePublicSources } from "./auto-source-triage";
import { identityNameUsable, resultMentionsFullName, platformForPublicUrl, type SearchCandidate } from "./google-public-search.server";

export type AutofillSource = { url: string; title: string; kind: "linkedin" | "company_bio" | "article" | "website" | "podcast_transcript" | "video_transcript" | "x_post"; excerpts: string[] };
export type AutofillResult = {
  ok: boolean; error?: string;
  name: string; role: string; company: string; headline: string; about: string;
  posts: string[]; sources: AutofillSource[]; searched: number; dossier: Dossier | null;
  /** Search suggestions needing human identity confirmation: never analyzed as subject evidence. */
  candidates?: SearchCandidate[];
  researchStats?: { discovered: number; attributed: number; forReview: number; analyzed: number; queries: number; autoAdded?: number; excluded?: number; retrieved?: number; inaccessible?: number; attempted?: number; extractorConfigured?: boolean; };
  /** Public headshot from the exact LinkedIn profile, when LinkedIn exposes one. */
  photoUrl: string | null;
};

const FC = "https://api.firecrawl.dev/v2";
const empty = (error: string, searched = 0): AutofillResult => ({ ok: false, error, name: "", role: "", company: "", headline: "", about: "", posts: [], sources: [], searched, dossier: null, photoUrl: null });

type Hit = { url: string; title?: string; description?: string; markdown?: string };
const readablePage = (hit: Hit) => !!hit.markdown && validReaderText(hit.markdown, 120) &&
  validReaderText((hit.title ? "Title: " + hit.title + "\n" : "") + hit.markdown, 120);
// Rotates through configured Firecrawl keys: when one runs out of credits (402), the next key takes over automatically.
function keyRing(): { keys: string[]; i: number } {
  const keys = [process.env["FIRECRAWL_API_KEY_2"], process.env["FIRECRAWL_API_KEY"], process.env["FIRECRAWL_API_KEY_1"]].filter((k): k is string => !!k);
  return { keys, i: 0 };
}
async function search(query: string, ring: { keys: string[]; i: number }, limit: number, scrape: boolean): Promise<Hit[] | { failed: number }> {
  // Snapshot the start index: concurrent queries must not advance each other's
  // attempts past a configured key or keep retrying an exhausted one.
  const start = ring.i;
  for (let attempt = 0; attempt < ring.keys.length; attempt++) {
    const index = (start + attempt) % ring.keys.length;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 32000);
    try {
      const r = await fetch(`${FC}/search`, {
        method: "POST", signal: controller.signal,
        headers: { Authorization: `Bearer ${ring.keys[index]}`, "Content-Type": "application/json" },
        body: JSON.stringify({ query, limit, timeout: 30000, ...(scrape ? { scrapeOptions: { formats: ["markdown"], onlyMainContent: true } } : {}) }),
      });
      if (!r.ok) {
        if ([401, 402, 403, 429].includes(r.status) || r.status >= 500) continue;
        return { failed: r.status };
      }
      const j = await r.json();
      const hits = j?.data?.web ?? j?.data ?? [];
      ring.i = index;
      return Array.isArray(hits) ? hits.filter(h => !!h && typeof h.url === "string").map(h => ({
        url: h.url, title: typeof h.title === "string" ? h.title : "",
        description: typeof h.description === "string" ? h.description : "",
        markdown: typeof h.markdown === "string" ? h.markdown : "",
      })) : [];
    } catch {
      // A timeout, network error or malformed response must not discard pages
      // already obtained from another provider or another search lane.
    } finally { clearTimeout(timeout); }
  }
  return [];
}

/** Bounded Firecrawl server extraction for high-quality public source candidates. */
async function retrievePublicResearchPage(url: string, ring: { keys: string[]; i: number }): Promise<Hit | null> {
  if (!publicResearchUrl(url) || new URL(url).protocol !== "https:") return null;
  const inexpensive = await aetherisCrawlText(url).catch(() => null);
  if (inexpensive && validReaderText(inexpensive, 120)) return { url, markdown: inexpensive.slice(0, 24000) };
  const freeReader = await readPublicPageFallback(url).catch(() => null);
  if (freeReader && validReaderText(freeReader, 120)) return { url, markdown: freeReader.slice(0, 24000) };
  if (!ring.keys.length) return null;
  const start = ring.i;
  for (let attempt = 0; attempt < ring.keys.length; attempt++) {
    const index = (start + attempt) % ring.keys.length;
    const key = ring.keys[index];
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 11000);
    try {
      const response = await fetch(FC + "/scrape", {
        method: "POST", signal: controller.signal,
        headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
        body: JSON.stringify({ url, formats: ["markdown"], onlyMainContent: true, timeout: 9000 }),
      });
      if ([401, 402, 403, 429].includes(response.status) || response.status >= 500) continue;
      if (!response.ok) return null;
      const data = await response.json() as { data?: { markdown?: string; metadata?: { title?: string } }; markdown?: string; metadata?: { title?: string } };
      const body = (data.data?.markdown ?? data.markdown ?? "").trim();
      const rawTitle = data.data?.metadata?.title ?? data.metadata?.title ?? "";
      const title = typeof rawTitle === "string" ? rawTitle : "";
      if (!readablePage({ url, title, markdown: body })) return null;
      ring.i = index;
      return { url, title, markdown: body.slice(0, 24000) };
    } catch {
      // Continue only as far as the configured key ring allows.
    } finally { clearTimeout(timeout); }
  }
  return null;
}
async function retrievePublicResearchText(url: string, ring: { keys: string[]; i: number }): Promise<string | null> {
  return (await retrievePublicResearchPage(url, ring))?.markdown ?? null;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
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
  inferences: arr(obj({ category: str, claim: str, probability: { type: "integer" }, basis: { type: "string", enum: ["direct", "triangulated", "extrapolated"] }, reasoning: str, chain: arr(str), supporting: cited, contradicting: cited, wouldChangeIf: str })),
  mindset: obj({ coreBeliefs: arr(str), mentalModels: arr(str), valuesHierarchy: arr(str), vocabulary: arr(str), communicationRules: arr(str), decisionHeuristics: arr(str), persuadedBy: arr(str), turnedOffBy: arr(str) }),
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
  inferences: { category: string; claim: string; probability: number; basis: "direct" | "triangulated" | "extrapolated"; reasoning: string; chain: string[]; supporting: { text: string; source: number }[]; contradicting: { text: string; source: number }[]; wouldChangeIf: string }[];
  mindset: import("./dossier").MindsetProfile;
};

async function extract(docs: { url: string; title: string; text: string; attribution?: string }[], url: string, apiKey: string): Promise<Raw> {
  const corpus = docs.map((d, i) => `### SOURCE ${i}\nURL: ${d.url}\nTITLE: ${d.title}\nATTRIBUTION: ${d.attribution ?? "unverified"}\n${sourceTextForExtraction(d.text, d.attribution)}`).join("\n\n");
  const instructions = `You are a meticulous professional-intelligence investigator building a dossier on the professional identified by this public research reference: ${url}.\nInvestigate the corroborated professional footprint beyond LinkedIn. An article ABOUT a person is not necessarily written BY them. Distinguish reported biography from direct authored language. NAME_AND_COMPANY and NAME_AND_URL are contextual matches, not proof of authorship; never quote their text as the subject's own words unless explicitly attributed in the page.\nInclude sourced projects, works, articles, business roles, interviews and career chronology. Do not infer private psychological conditions, vulnerabilities, or hidden motives.
Work like a detective: cross-reference every source, discard sources about a different person with the same name (mark them "irrelevant"), and connect clues (employers, schools, ventures, handles, recurring themes).

Fill EVERY field you can support from the sources:
- Identity: name, current role, company, headline, location (city/region only if stated).
- summary: a 3-5 sentence investigator's read of who they are professionally.
- education: every school/program mentioned. career: every role/employer with years. businesses: companies they founded, own, advise, invest in or sit on boards of, with website URL if present.
- links: every profile or site that belongs to them (LinkedIn, X/Twitter, YouTube, podcast, GitHub, Medium, Substack, personal site, company site, Instagram/TikTok if professional). Only URLs that appear in the sources.
- topics: recurring professional themes they talk about.
- psychology: a professional behavioral read (motivators, working style, decision style, pressure points = what frustrates or stresses them professionally, howToEngage = concrete tips). Each trait: confidence 0-100 reflecting evidence strength, plus 1-3 evidence quotes.
- mbti: estimate a Myers-Briggs type from observable communication. ALWAYS commit to exactly one letter per axis (never blank) — if evidence is thin, pick the more likely pole with lean 50-60 and low confidence. For each axis give the letter, lean 50-100 (how far toward that letter), confidence 0-100, a plain-English explanation, and 1-3 evidence quotes. Overall confidence should be modest (rarely above 70) because this is a hypothesis, not a test result.
- inferences: TRIANGULATE. Fill the gaps the sources don't state directly by combining 2+ independent clues (e.g. career path + language + ventures + schools). Produce 12-20 inferences across categories such as: risk appetite, how they evaluate vendors/partners, likely current priorities, likely objections, preferred meeting format, pace/urgency, autonomy vs consensus, status/recognition drivers, learning style, conflict style, how they measure success, what they'd likely say no to, career ambition direction. For each: claim (a concrete statement), probability 5-95 (a calibrated % that it's true — use LOW numbers for weak hunches too; include some below 50), basis (direct = stated, triangulated = combined clues, extrapolated = pattern-based guess), reasoning (plain English: "Because X and Y, and Z, therefore..."), chain (2-5 short logical steps from clue to conclusion), supporting and contradicting verbatim quotes, wouldChangeIf (what evidence would flip it).
- mindset: a portable "mindset profile" describing how they appear to think, for use by other systems to understand and communicate WITH them (not to impersonate them): coreBeliefs they express, mentalModels/frameworks they use, valuesHierarchy (ordered), vocabulary (signature words/phrases they actually use), communicationRules (how they structure messages), decisionHeuristics, persuadedBy, turnedOffBy.
- posts: verbatim things they wrote or said. about: verbatim bio text.
- sources: for each source index, kind and up to 5 verbatim excerpts showing how they communicate or decide.

HARD RULES: Every quote/evidence text must be copied VERBATIM from the numbered source it cites. Never invent facts; use "" or [] when unknown. Never infer or mention health, mental-health diagnoses, religion, politics, ethnicity, sexual orientation, family, or other sensitive traits. Keep the whole response under 5000 words.`;
  const r = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "fetch" },
    body: JSON.stringify({
      model: "openai/gpt-6-astra", stream: true, store: false,
      reasoning: { effort: "low", summary: "auto" }, include: ["reasoning.encrypted_content"],
      instructions, input: corpus,
      text: { format: { type: "json_schema", name: "dossier", strict: true, schema: SCHEMA } },
    }),
  });
  if (!r.ok || !r.body) {
    const t = await r.text();
    console.error(`AI gateway [${r.status}]: ${t.slice(0, 500)}`);
    throw new Error(r.status === 402 ? "AI credits are used up. Add credits in Settings → Plans & credits." : r.status === 429 ? "Too many requests right now. Try again in a minute." : `AI analysis failed (${r.status}).`);
  }
  const reader = r.body.getReader(); const dec = new TextDecoder();
  let buf = "", out = "", refused = false, failed = false;
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line.startsWith("data:")) continue;
      const d = line.slice(5).trim(); if (!d || d === "[DONE]") continue;
      try {
        const ev = JSON.parse(d);
        if (ev.type === "response.output_text.delta") out += ev.delta;
        else if (ev.type === "response.refusal.delta") refused = true;
        else if (ev.type === "error" || ev.type === "response.failed") failed = true;
      } catch { /* partial frame */ }
    }
  }
  if (failed) throw new Error("AI analysis failed.");
  if (refused || !out) throw new Error("The AI couldn't analyze these sources.");
  return JSON.parse(out) as Raw;
}

/** Research a known professional even when no LinkedIn URL exists. */
export const autoResearchPerson = createServerFn({ method: "POST" })
  .validator((d) => z.object({
    url: z.string().trim().max(500).optional().default(""),
    name: z.string().trim().max(120).optional().default(""),
    company: z.string().trim().max(120).optional().default(""),
  }).parse(d))
  .handler(async ({ data }): Promise<AutofillResult> => {
    const { getGateUser } = await import("../gate.server");
    if (!(await getGateUser())) return empty("Unlock your workspace to use public research.");
    return runPublicSourceEnrichment(data.url, { name: data.name, company: data.company });
  });

export const autofillFromLinkedIn = createServerFn({ method: "POST" })
  .validator((d) => z.object({
    url: z.string().trim().min(1).max(500).transform((u) => (/^https?:\/\//i.test(u) ? u : `https://${u.replace(/^\/+/, "")}`)),
    name: z.string().trim().max(120).optional(),
    company: z.string().trim().max(120).optional(),
  }).parse(d))
  .handler(async ({ data }): Promise<AutofillResult> => {
    const { getGateUser } = await import("../gate.server");
    if (!(await getGateUser())) return empty("Unlock your workspace to use this scan. Public previews are available on the homepage.");
    return runPublicSourceEnrichment(data.url, { name: data.name, company: data.company });
  });

/** Server-only source enrichment shared with the public self-scan funnel. */
export async function runPublicSourceEnrichment(inputUrl: string, hint: { name?: string; company?: string } = {}): Promise<AutofillResult> {
    const data = { url: /^(?:www\.)?linkedin\.com\/in\//i.test(inputUrl.trim()) ? "https://" + inputUrl.trim() : inputUrl.trim() };
    const ring = keyRing(); const aiKey = process.env["LOVABLE_API_KEY"];
    const slug = linkedInProfileSlug(data.url) ?? "";
    if (!slug && !ring.keys.length && !freeDiscoveryConfigured()) return empty(
      "No public discovery provider is configured. Add a Brave Search API key or an existing Google search configuration. Aetheris Crawl can extract pages once discovered.");
    // Fetch the submitted profile independently of search indexing and before
    // requiring a full name. Handles such as /in/thejosephtoney are not names.
    if (slug) data.url = "https://www.linkedin.com/in/" + slug;
    const [directProfile, identity] = await Promise.all([
      slug ? retrievePublicResearchPage(data.url, ring) : Promise.resolve(null),
      slug ? resolveLinkedInPublicIdentity(data.url).catch(() => null) : Promise.resolve(null),
    ]);
    let exactIdentityHit: Hit | null = identity?.profileHit ?? null;
    let identityQueries = 0;
    const slugName = simplifySlugDerivedName(slug.replace(/-[0-9a-f]{5,}$/i, "").replace(/[-_]+/g, " ").replace(/\d+/g, "").trim());
    const suppliedName = identityNameUsable(hint.name ?? "") ? hint.name!.trim() : "";
    let identityName = suppliedName || exactProfileName(directProfile?.title, directProfile?.markdown) || identity?.name || "";
    // A Firecrawl-only installation must also be able to resolve a compact
    // handle. Accept only the exact submitted profile, never a similar name.
    if (slug && !identityNameUsable(identityName) && ring.keys.length) {
      identityQueries++;
      const exactSearch = await search('site:linkedin.com/in/ "' + slug + '"', ring, 5, true);
      if (Array.isArray(exactSearch)) {
        exactIdentityHit = exactSearch.find(hit => linkedInProfileSlug(hit.url) === slug) ?? exactIdentityHit;
        identityName = exactProfileName(exactIdentityHit?.title, exactIdentityHit?.markdown);
      }
    }
    identityName ||= identityNameUsable(slugName) ? slugName : "";
    // A LinkedIn slug such as lisa-a-broderick must not force searches for
    // the exact phrase "Lisa A Broderick" when authored bios use "Lisa Broderick".
    const person = simplifySlugDerivedName(identityName);
    const company = (hint.company ?? "").trim() || identity?.company || "";
    if (!identityNameUsable(person)) {
      // The exact page is attributable even when it lacks a parsable title or
      // H1. Keep that evidence without inventing a name or broadening research
      // to another person; a later user-supplied name can unlock discovery.
      const profile = directProfile ?? exactIdentityHit;
      const text = profile?.markdown?.trim() ?? "";
      if (slug && profile && readablePage(profile)) return {
        ok: true, name: "", role: "", company, headline: "", about: "", posts: [],
        sources: [{ url: data.url, title: "Public LinkedIn excerpt: " + (profile?.title || "LinkedIn profile"),
          kind: "linkedin", excerpts: [text.slice(0, 24000)] }],
        searched: 1, dossier: null, photoUrl: null, candidates: [],
        researchStats: { discovered: 1, attributed: 1, forReview: 0, analyzed: 0,
          queries: identityQueries, autoAdded: 1, excluded: 0, attempted: 1,
          retrieved: Number(!!directProfile), inaccessible: Number(!directProfile), extractorConfigured: true },
      };
      return empty("LinkedIn did not expose a reliable full name. Add the person's name to continue public-web research; no unrelated identities were assumed.");
    }

    const photoPromise = slug ? fetchLinkedInPhoto(data.url).catch(() => null) : Promise.resolve(null);
    const t0 = Date.now();
    // Search general public sources first. LinkedIn is one candidate, not a
    // mandatory identity gate, and ordinary web discovery does not use Firecrawl.
    const free = await discoverFreeProfessionalSources(person, company).catch(() => ({
      hits: [], requests: 0, provider: "none" as const,
    }));
    const exactListing = exactIdentityHit ?? (slug ? free.hits.find(hit => linkedInProfileSlug(hit.url) === slug) : undefined);
    const profileHit: Hit | undefined = slug ? {
      ...exactListing, ...directProfile, url: data.url,
      title: directProfile?.title || exactListing?.title || exactProfileName("", directProfile?.markdown) || "LinkedIn profile",
      // Do not prepend a stale search snippet to a complete retrieved body.
      description: directProfile ? "" : exactListing?.description,
    } : undefined;
    const liHits: Hit[] = profileHit ? [profileHit] : [];
    const googleHits = free.hits;
    const own = profileHit;
    const parts = (own?.title ?? "").replace(/\|\s*LinkedIn.*/i, "")
      .split(/\s[-–|]\s/).map(v => v.trim()).filter(Boolean);
    const searchName = person;
    const q = '"' + searchName.replace(/"/g, "") + '"';

    // Round 2: comprehensive professional discovery. Distinct search lanes
    // prevent the scan from silently shrinking to just LinkedIn and a few
    // profile-linked websites. Discovery does not establish authorship.
    const context = company ? ' "' + company.replace(/"/g, "") + '"' : "";
    // Paid search is a fallback for inadequate free discovery, never the default.
    // Search results are leads; expensive extraction is still targeted per URL.
    const queries: [string, number, boolean][] = free.hits.some(h => (h.markdown || "").trim().length >= 120) || !ring.keys.length ? [] : [
      [q + context + " professional biography education employment", 6, true],
      [q + context + " interview experience university leadership", 6, true],
    ];
    const results = await Promise.all(queries.map(([qq, limit, scrape]) => search(qq, ring, limit, scrape)));
    console.log("[autofill] free-first discovery " + (Date.now() - t0) + "ms, free=" + free.hits.length + ", firecrawlQueries=" + queries.length);
    const allHits = [
      ...liHits,
      ...googleHits,
      ...results.flatMap(r => Array.isArray(r) ? r : []),
    ].map(hit => {
      // Keep the richest validated exact-profile body. A reader can return a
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
    const triage = await triagePublicSources({
      hits: allHits, linkedinUrl: data.url, name: searchName, company,
      retrieve: pageUrl => {
        if (slug && linkedInProfileSlug(pageUrl) === slug) {
          // Reuse the bounded attempt above instead of fetching a failed
          // profile twice in the same scan.
          profileAttemptCountedByTriage = true;
          return Promise.resolve(directProfile?.markdown ?? null);
        }
        return retrievePublicResearchText(pageUrl, ring);
      },
      budget: 20, maxDocs: 35, concurrency: 4,
    });
    const candidates: SearchCandidate[] = triage.review
      .filter(h => resultMentionsFullName(h, searchName) && !!publicResearchUrl(h.url))
      .map(h => ({
        url: publicResearchUrl(h.url)!,
        title: (h.title || "Uncertain public page").slice(0, 160),
        snippet: (h.description || "").slice(0, 300),
        platform: platformForPublicUrl(h.url) || "Web",
        provider: free.provider === "google" ? "google" as const : "brave" as const,
        identityStatus: "unverified" as const,
      }));
    const docs = triage.accepted.map(d => ({
      url: d.url, title: d.title, text: d.text,
      attribution: d.attribution, score: d.score,
    }));
    const stats = {
      discovered: triage.examined,
      attributed: docs.length,
      forReview: candidates.length,
      analyzed: docs.length,
      queries: queries.length + free.requests + identityQueries,
      autoAdded: triage.autoAdded,
      excluded: triage.excluded,
      retrieved: triage.retrieved + Number(!!directProfile && !profileAttemptCountedByTriage),
      inaccessible: triage.inaccessible + Number(!!slug && !directProfile && !profileAttemptCountedByTriage),
      attempted: triage.attempted + Number(!!slug && !profileAttemptCountedByTriage),
      // Aetheris Crawl and Firecrawl are optional paid stages, but retrievePublicResearchText()
      // always falls back to the free, unconfigured public-page reader — extraction is never
      // actually unavailable, so reporting it as unconfigured misleads whoever is debugging a
      // zero-source scan into chasing the wrong fix.
      extractorConfigured: true,
    };
    console.log("[autofill] automatic source triage", JSON.stringify(stats));
    // Retain actual excerpts when structured synthesis is unavailable. Source
    // titles disclose how the page was associated with the subject.
    const asSource = (doc: ResearchDocument): AutofillSource => ({
      url: doc.url,
      title: (doc.attribution === "name_and_company"
        ? "Name + company corroborated: " : doc.attribution === "name_and_url"
        ? "Name + author page URL match (review attribution): "
        : doc.attribution === "links_exact_linkedin"
          ? "Exact-profile-linked page: " : "Public LinkedIn excerpt: ") + doc.title,
      kind: doc.attribution === "exact_linkedin" ? "linkedin" :
        doc.attribution === "name_and_company" ? "company_bio" :
        doc.attribution === "name_and_url" ? "article" : "website",
      excerpts: [fallbackResearchExcerpt(doc)],
    });
    const attributedSources = triage.accepted.map(asSource);
    const concise = async (): Promise<AutofillResult> => ({
      ok: true, name: searchName, role: parts[1] || "", company,
      headline: own?.title || "", about: "", posts: [],
      searched: triage.examined, dossier: null, photoUrl: await photoPromise,
      sources: attributedSources, candidates, researchStats: stats,
    });
    if (!docs.length || !aiKey) return concise();

    try {
      const t1 = Date.now();
      // Fetch the exact public profile's headshot in parallel with the AI pass.
      // One bounded HTTPS metadata read; no extra Firecrawl or AI cost. Non-fatal.
      const [x, photoUrl] = await Promise.all([
        extract(docs.slice(0, 22), data.url, aiKey),
        photoPromise,
      ]);
      console.log(`[autofill] ai ${Date.now() - t1}ms docs=${docs.length} photo=${!!photoUrl}`);
      const docNorm = docs.map((d) => norm(d.text));
      const allText = docNorm.join(" ");
      const inDoc = (q: string, i: number) => q.trim().length > 12 && !!docNorm[i]?.includes(norm(q).slice(0, 120));
      const real = (q: string) => q.trim().length > 12 && allText.includes(norm(q).slice(0, 120));
      const urlOf = (i: number) => docs[i]?.url ?? "";
      // Verify each quote against its cited source, falling back to any retrieved source.
      const cite = (ev: { text: string; source: number }[]): Cited[] => ev.flatMap((e) => {
        if (inDoc(e.text, e.source)) return [{ text: e.text, sourceUrl: urlOf(e.source) }];
        const j = docNorm.findIndex((_, k) => inDoc(e.text, k));
        return j >= 0 ? [{ text: e.text, sourceUrl: urlOf(j) }] : [];
      });
      const traits = (ts: Raw["psychology"]["motivators"]) => ts.map((t) => ({ ...t, confidence: Math.max(0, Math.min(90, t.confidence)), evidence: cite(t.evidence) }));
      const knownUrls = new Set(docs.map((d) => d.url));
      const linkOk = (u: string) => !!u && (knownUrls.has(u) || allText.includes(norm(u).slice(0, 60)) || docs.some((d) => d.text.includes(u)));

      const irrelevant = new Set(x.sources.filter((s) => s.kind === "irrelevant").map((s) => s.index));
      const sources: AutofillSource[] = x.sources
        .filter((s) => docs[s.index] && s.kind !== "irrelevant")
        .map((s) => ({ url: docs[s.index].url, title: asSource(docs[s.index]).title,
          kind: asSource(docs[s.index]).kind,
          // Keep the full bounded source first; clients retain only the first
          // few excerpts. Selected quotes supplement, never replace, its text.
          excerpts: [...asSource(docs[s.index]).excerpts, ...s.excerpts.filter((q) => inDoc(q, s.index))] }))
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
        inferences: (x.inferences ?? []).map((f) => {
          const supporting = cite(f.supporting), contradicting = cite(f.contradicting);
          // Calibrate: no verified support caps confidence; contradictions pull toward 50.
          let p = Math.max(5, Math.min(95, f.probability));
          if (!supporting.length) p = Math.min(p, f.basis === "extrapolated" ? 45 : 55);
          if (f.basis === "extrapolated") p = Math.min(p, 70);
          if (contradicting.length) p = Math.round(p - (p - 50) * Math.min(0.6, contradicting.length * 0.25));
          return { ...f, probability: p, supporting, contradicting };
        }).sort((a, b) => b.probability - a.probability),
        mindset: x.mindset,
      };
      // AI source selection may omit the true profile even when public search
      // returned it. Retain the attributed snippet; never synthesize one.
      // Preserve the verified LinkedIn excerpt AND separately attributable
      // professional webpages, even if the structured AI model omits them.
      // Keep every corroborated source even when AI source selection omits it.
      // Each fallback is literal retrieved text with its attribution label.
      for (const [index, attributed] of attributedSources.entries()) {
        if (irrelevant.has(index)) continue;
        if (!sources.some(src => src.url === attributed.url)) sources.push(attributed);
      }
      if (!sources.length) return concise();
      return { ok: true, name: x.name || searchName, role: x.role, company: x.company || company, headline: x.headline, about: real(x.about) ? x.about : "", posts: x.posts.filter(real), sources, searched: triage.examined, dossier, photoUrl, candidates, researchStats: stats };
    } catch (e) {
      console.error("[autofill] source enrichment unavailable:", e instanceof Error ? e.message : "unknown error");
      return concise();
    }
  }


/**
 * Bounded one-click public page extraction. Retrieval is performed by Firecrawl,
 * not by making arbitrary direct server requests to user supplied URLs.
 * Returned text is unverified until the reviewer confirms identity and authorship.
 */
export type CandidateTextResult = { ok: boolean; text: string; error?: string };
export const fetchPublicCandidateText = createServerFn({ method: "POST" })
  .validator((d) => z.object({ url: z.string().trim().url().max(700) }).parse(d))
  .handler(async ({ data }): Promise<CandidateTextResult> => {
    const { getGateUser } = await import("../gate.server");
    if (!(await getGateUser())) return { ok: false, text: "", error: "Unlock Mindprint before retrieving source content." };
    if (!publicResearchUrl(data.url)) return { ok: false, text: "", error: "Review requires a public website or social profile. Private-network and malformed links are blocked." };
    const safe = new URL(data.url);
    if (safe.protocol !== "https:" || safe.username || safe.password || safe.port)
      return { ok: false, text: "", error: "A public HTTPS profile URL is required." };
    const viaCrawl = await aetherisCrawlText(safe.href);
    if (viaCrawl) return { ok: true, text: viaCrawl.slice(0, 12000) };
    const ring = keyRing();
    if (!ring.keys.length) return { ok: false, text: "", error: "Aetheris Crawl could not retrieve this page and Firecrawl is not configured. Open the source and paste attributable text." };
    for (let i = 0; i < ring.keys.length; i++) {
      const ctrl = new AbortController();
      const timeout = setTimeout(() => ctrl.abort(), 14000);
      try {
        const response = await fetch(FC + "/scrape", {
          method: "POST", signal: ctrl.signal,
          headers: { Authorization: "Bearer " + ring.keys[i], "Content-Type": "application/json" },
          body: JSON.stringify({ url: safe.href, formats: ["markdown"], onlyMainContent: true, timeout: 12000 }),
        });
        if (response.status === 402 && i < ring.keys.length - 1) continue;
        if (!response.ok) return { ok: false, text: "", error: "This page could not be retrieved (" + response.status + "). Open it and paste the relevant text instead." };
        const payload = await response.json() as { data?: { markdown?: string }; markdown?: string };
        const body = (payload.data?.markdown ?? payload.markdown ?? "").replace(/\r\n?/g, "\n").trim().slice(0, 12000);
        if (body.length < 60) return { ok: false, text: "", error: "The page did not provide enough readable public text. You can still paste it manually." };
        return { ok: true, text: body };
      } catch (e) {
        if (i === ring.keys.length - 1) return { ok: false, text: "", error: "The public page retrieval timed out or was blocked. Open the original source and paste its text." };
      } finally { clearTimeout(timeout); }
    }
    return { ok: false, text: "", error: "Public source retrieval is currently unavailable." };
  });
