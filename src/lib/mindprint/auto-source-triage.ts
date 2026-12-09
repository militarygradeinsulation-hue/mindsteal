/**
 * Automatic public source triage.
 *
 * 1. Search widely.
 * 2. Retrieve readable content for candidate pages without useful page text.
 * 3. Add only pages with independent identity corroboration.
 * 4. Exclude inaccessible, irrelevant and duplicate URLs from the active queue.
 * 5. Leave a small optional review list for readable but ambiguous matches.
 *
 * This is identity attribution, NOT psychological verification. A professional
 * biography is not necessarily authored by its subject.
 */
import {
  classifyResearchHit, companyAliases, nameInPublicPath, publicResearchUrl, type ResearchDocument, type ResearchHit,
} from "./research-attribution";
import { citesExactLinkedInProfile, linkedInPostBelongsToProfile, linkedInProfileSlug, normalizedPassage } from "./public-source-discovery";
import { resultMentionsFullName } from "./public-search-candidates";

export type FetchPublicText = (url: string) => Promise<string | null>;
export type SourceTriage = {
  accepted: ResearchDocument[];
  review: ResearchHit[];
  examined: number;
  autoAdded: number;
  retrieved: number;
  excluded: number;
  inaccessible: number;
  ambiguous: number;
  attempted: number;
  searchExcerpts: number;
};

const canonical = (input: string): string | null => {
  const url = publicResearchUrl(input);
  if (!url) return null;
  const u = new URL(url);
  if (u.protocol !== "https:") return null;
  u.pathname = u.pathname.replace(/\/+$/, "") || "/";
  return u.toString();
};
const adequate = (text?: string) => (text ?? "").trim().length >= 120;
const supportsCandidate = (hit: ResearchHit, name: string, linkedinUrl: string) =>
  resultMentionsFullName(hit, name) ||
  // Podcast and authored-story titles frequently omit the guest name even
  // though the canonical path includes their complete identity.
  (nameInPublicPath(hit.url, name) && !LISTING_TITLE.test(hit.title || "")) ||
  linkedInPostBelongsToProfile(hit.url, linkedinUrl) ||
  citesExactLinkedInProfile((hit.description || "") + "\n" + (hit.markdown || ""), linkedinUrl) ||
  (linkedInProfileSlug(hit.url) !== null && linkedInProfileSlug(hit.url) === linkedInProfileSlug(linkedinUrl));

/** Name and employer in the same passage (~300 chars) of the opening body —
 * "Clayton White, co-founder of MFR" — not a directory listing them apart. */
/** Directories and listings name many people; they never auto-attach on body text alone. */
const LISTING_TITLE = /\b(directory|directories|members|attendees|participants|employees|staff list|search results|people search|lookup|list of|roster|exhibitors|sponsors)\b/i;
export function nameNearCompany(text: string, name: string, company: string): boolean {
  const flat = (v: string) => " " + v.toLowerCase().replace(/\./g, "").replace(/[^a-z0-9]+/g, " ").trim() + " ";
  const body = flat(text.slice(0, 2600));
  const who = flat(name).trim();
  if (!who) return false;
  const aliases = companyAliases(company).map(a => flat(a).trim()).filter(Boolean);
  for (let i = body.indexOf(" " + who + " "); i >= 0; i = body.indexOf(" " + who + " ", i + 1)) {
    const window = body.slice(Math.max(0, i - 300), i + who.length + 300);
    if (aliases.some(a => window.includes(" " + a + " "))) return true;
  }
  return false;
}

export function researchSourceFamily(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "unknown";
  }
}

function mirroredEvidence(key: string, selectedKeys: string[]): boolean {
  if (key.length < 160) return false;
  return selectedKeys.some(previous =>
    previous === key || (Math.min(previous.length, key.length) >= 180 &&
      (previous.includes(key) || key.includes(previous))));
}

/**
 * Preserve high-confidence ordering while preventing one publisher or a set of
 * mirrored copies from consuming the whole analysis window. A publisher gets
 * up to three first-pass slots; remaining pages can fill unused capacity after
 * other source families have had a chance to contribute.
 */
export function selectDiverseResearchDocuments(
  docs: ResearchDocument[], maxDocs: number,
): ResearchDocument[] {
  const limit = Math.max(0, maxDocs);
  if (!limit) return [];
  const selected: ResearchDocument[] = [];
  const deferred: ResearchDocument[] = [];
  const familyCounts = new Map<string, number>();
  const evidenceKeys: string[] = [];

  const add = (doc: ResearchDocument) => {
    selected.push(doc);
    const family = researchSourceFamily(doc.url);
    familyCounts.set(family, (familyCounts.get(family) ?? 0) + 1);
    const key = normalizedPassage(doc.text);
    if (key.length >= 160) evidenceKeys.push(key);
  };

  for (const doc of docs) {
    const key = normalizedPassage(doc.text);
    if (mirroredEvidence(key, evidenceKeys)) continue;
    const family = researchSourceFamily(doc.url);
    if ((familyCounts.get(family) ?? 0) < 3) add(doc);
    else deferred.push(doc);
    if (selected.length >= limit) return selected;
  }

  for (const doc of deferred) {
    if (selected.length >= limit) break;
    const key = normalizedPassage(doc.text);
    if (mirroredEvidence(key, evidenceKeys)) continue;
    add(doc);
  }
  return selected;
}

/** Bounded parallel fetch with no single-source failure aborting the scan. */
/** Spread bounded page reads across publishers before filling remaining slots.
 * The old score-only limit could spend every request on one search-result
 * publisher while ignoring independent interviews, podcasts and biographies.
 */
export function prioritizeDiversePageReads<T extends { url: string }>(
  ranked: T[], budget: number, preferredPerFamily = 2,
): T[] {
  const limit = Math.max(0, Math.floor(budget));
  if (!limit) return [];
  const selected: T[] = [], used = new Set<string>();
  const family = (item: T) => researchSourceFamily(item.url);
  const counts = new Map<string, number>();
  for (const item of ranked) {
    if (selected.length >= limit) break;
    if (used.has(item.url)) continue;
    const key = family(item);
    if ((counts.get(key) ?? 0) >= preferredPerFamily) continue;
    selected.push(item); used.add(item.url);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  for (const item of ranked) {
    if (selected.length >= limit) break;
    if (used.has(item.url)) continue;
    selected.push(item); used.add(item.url);
  }
  return selected;
}

async function collectPages(
  hits: ResearchHit[], retrieve: FetchPublicText, concurrency: number,
): Promise<Array<{ hit: ResearchHit; body: string | null }>> {
  const output: Array<{ hit: ResearchHit; body: string | null }> = new Array(hits.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, hits.length) }, async () => {
    for (;;) {
      const i = next++;
      if (i >= hits.length) return;
      let body: string | null = null;
      try { body = await retrieve(hits[i].url); } catch { /* blocked pages are not imported */ }
      output[i] = { hit: hits[i], body: adequate(body || "") ? body : null };
    }
  }));
  return output;
}

export async function triagePublicSources(args: {
  hits: ResearchHit[]; linkedinUrl: string; name: string; company: string;
  retrieve: FetchPublicText; budget?: number; maxDocs?: number; concurrency?: number;
  /** Pages the reader is known to refuse. They keep their search-excerpt
   * fallback but never consume a page-read slot or a provider credit. */
  skipRetrieval?: (url: string) => boolean;
}): Promise<SourceTriage> {
  const { linkedinUrl, name, company, retrieve } = args;
  const budget = Math.min(Math.max(0, args.budget ?? 12), 20);
  const concurrency = Math.min(Math.max(1, args.concurrency ?? 4), 5);
  const maxDocs = Math.min(Math.max(1, args.maxDocs ?? 22), 50);
  const distinct = new Map<string, ResearchHit>();
  for (const hit of args.hits) {
    const url = canonical(hit.url);
    if (!url) continue;
    const previous = distinct.get(url);
    if (!previous || (hit.markdown?.length ?? 0) > (previous.markdown?.length ?? 0))
      distinct.set(url, { ...hit, url });
  }

  const resolved = [...distinct.values()];
  // Content that the search provider already scraped can be considered
  // immediately. Search-result snippets remain lower-confidence factual
  // evidence and are used only as a fallback when a second page fetch fails.
  const ready = resolved.filter(hit => adequate(hit.markdown));
  // Search engines do not rank for identity confidence. Always try the exact
  // submitted profile and corroborated biographies before unrelated mentions.
  const scoreCandidate = (hit: ResearchHit): number => {
    const exact = linkedInProfileSlug(linkedinUrl);
    const profile = linkedInProfileSlug(hit.url);
    if (exact && profile === exact) return 100;
    if (linkedInPostBelongsToProfile(hit.url, linkedinUrl)) return 95;
    if (citesExactLinkedInProfile((hit.description || "") + "\n" + (hit.markdown || ""), linkedinUrl)) return 90;
    // Spend the bounded read budget on pages whose search preview already
    // names the employer before namesakes that share only the name.
    const employer = company && companyAliases(company).some(alias =>
      (" " + normalizedPassage((hit.title || "") + " " + (hit.description || "")) + " ").includes(" " + normalizedPassage(alias) + " "));
    if (resultMentionsFullName({ title: hit.title || "", description: "" }, name)) return employer ? 80 : 60;
    if (employer && resultMentionsFullName(hit, name)) return 70;
    return 10;
  };
  const fetchCandidates = resolved.filter(hit =>
    !adequate(hit.markdown) && supportsCandidate(hit, name, linkedinUrl)
  ).sort((a, b) => scoreCandidate(b) - scoreCandidate(a));
  const unreadable = args.skipRetrieval ? fetchCandidates.filter(hit => args.skipRetrieval!(hit.url)) : [];
  const needsFetch = prioritizeDiversePageReads(fetchCandidates.filter(hit => !unreadable.includes(hit)), budget);
  const downloaded = await collectPages(needsFetch, retrieve, concurrency);
  const accessible = downloaded.flatMap(({ hit, body }) =>
    body ? [{ ...hit, markdown: body, description: hit.description }] : []);
  const fetched = new Set(downloaded.map(x => x.hit.url));
  const fetchedOk = new Set(accessible.map(x => x.url));

  // A fresh extraction outranks a duplicate snippet from the search index.
  const bodies = new Map<string, ResearchHit>();
  for (const hit of [...ready, ...accessible]) {
    const doc = bodies.get(hit.url);
    if (!doc || (hit.markdown?.length ?? 0) > (doc.markdown?.length ?? 0))
      bodies.set(hit.url, hit);
  }

  const accepted: ResearchDocument[] = [], review: ResearchHit[] = [];
  const searchExcerptDocs: ResearchDocument[] = [];
  const failedFetchHits = [...downloaded.filter(({ body }) => !body).map(({ hit }) => hit), ...unreadable];
  // A search listing for the exact supplied LinkedIn URL can corroborate the
  // professional's public name. Together with a separate biography whose
  // title AND path match that name, this supports importing contextual
  // background (not claiming that the subject authored the page).
  const confirmedProfileName = !!linkedInProfileSlug(linkedinUrl) && resolved.some(hit =>
    linkedInProfileSlug(hit.url) === linkedInProfileSlug(linkedinUrl) &&
    resultMentionsFullName({ title: hit.title || "", description: hit.description || "" }, name)
  );
  const sorted = [...bodies.values()];
  const weakMatches: { match: ResearchDocument; hit: ResearchHit }[] = [];
  // Matching names across publishers do not establish a shared identity.
  for (const hit of sorted) {
    const match = classifyResearchHit(hit, linkedinUrl, name, company);
    const titleNameMatch = resultMentionsFullName({ title: hit.title || "", description: "" }, name);
    const direct = match?.attribution === "exact_linkedin" || match?.attribution === "linkedin_post" || match?.attribution === "links_exact_linkedin";
    // A name in an unrelated directory footer and an employer somewhere in
    // a long page do not establish authorship. Require the subject in title
    // for employer-corroborated automatic inclusion.
    // Name in the opening body (classifyResearchHit checks the first 2,600
    // chars) plus employer is enough: podcast and article headlines rarely
    // carry the guest's name.
    if (match?.attribution === "name_and_url") { weakMatches.push({ match, hit }); continue; }
    if (match && (direct || (match.attribution === "name_and_company" &&
          (titleNameMatch || (nameNearCompany(match.text, name, company) && !LISTING_TITLE.test(hit.title || ""))))))
      accepted.push(match);
    else if (supportsCandidate(hit, name, linkedinUrl)) review.push(hit);
  }

  // Name-in-title-and-URL pages (guest episodes, bios) attach only with corroboration: the exact
  // LinkedIn listing confirms the name, or two different publishers independently name the person.
  // identity-resolution.ts then confirms or rejects each against the subject's anchors before
  // synthesis and again at render, so namesakes never count as evidence.
  const weakHosts = new Set(weakMatches.map(({ match }) => { try { return new URL(match.url).hostname.replace(/^www\./, "").split(".").slice(-2).join("."); } catch { return match.url; } }));
  const weakCorroborated = confirmedProfileName || weakHosts.size >= 2;
  for (const { match, hit } of weakMatches) {
    if (weakCorroborated && !LISTING_TITLE.test(hit.title || "")) accepted.push(match);
    else if (supportsCandidate(hit, name, linkedinUrl)) review.push(hit);
  }

  // If a page itself is blocked, retain a strongly attributed search excerpt
  // instead of collapsing the scan to zero. These excerpts are factual
  // discovery evidence only; downstream behavioral synthesis must not treat
  // them as authored page text.
  const acceptedUrls = new Set(accepted.map(doc => canonical(doc.url)));
  for (const hit of failedFetchHits) {
    const url = canonical(hit.url);
    if (!url || acceptedUrls.has(url)) continue;
    const snippet = [hit.title, hit.description].filter(Boolean).join("\n").replace(/\s+/g, " ").trim();
    if (snippet.length < 55) continue;
    let match = classifyResearchHit({ ...hit, markdown: snippet }, linkedinUrl, name, company);
    const titleNameMatch = resultMentionsFullName({ title: hit.title || "", description: "" }, name);
    const compact = (value: string) => value.toLowerCase().replace(/\./g, "").replace(/[^a-z0-9]+/g, " ").trim();
    const factualDirectoryMatch = !match && confirmedProfileName && resultMentionsFullName(hit, name) &&
      !!company && compact(snippet).includes(compact(company));
    if (factualDirectoryMatch) match = {
      url, title: (hit.title || url).slice(0, 170), text: snippet.slice(0, 1200),
      attribution: "name_and_company", score: 40, evidenceClass: "search_excerpt",
    };
    const direct = match?.attribution === "exact_linkedin" || match?.attribution === "linkedin_post" || match?.attribution === "links_exact_linkedin";
    const strongContext = match?.attribution === "name_and_company" && (titleNameMatch || confirmedProfileName);
    if (!match || (!direct && !strongContext)) continue;
    const excerpt = { ...match, text: snippet.slice(0, 1200), score: Math.min(match.score, 55), evidenceClass: "search_excerpt" as const };
    searchExcerptDocs.push(excerpt);
    accepted.push(excerpt);
    acceptedUrls.add(url);
  }

  accepted.sort((a, b) =>
    (a.evidenceClass === "search_excerpt" ? 1 : 0) - (b.evidenceClass === "search_excerpt" ? 1 : 0) ||
    b.score - a.score || b.text.length - a.text.length);
  const selected = selectDiverseResearchDocuments(accepted, maxDocs);
  const selectedUrls = new Set(selected.map(x => canonical(x.url)));
  const remainingReview = review
    .filter(x => !selectedUrls.has(canonical(x.url)))
    .slice(0, 6);
  const inaccessible = downloaded.length - fetchedOk.size;
  return {
    accepted: selected, review: remainingReview,
    examined: resolved.length, autoAdded: selected.length,
    retrieved: fetchedOk.size, attempted: fetched.size,
    inaccessible,
    ambiguous: remainingReview.length,
    searchExcerpts: selected.filter(doc => doc.evidenceClass === "search_excerpt").length,
    excluded: Math.max(0, resolved.length - selected.length - remainingReview.length),
  };
}
