import type { CompetitiveLandscape, CompetitorMatch } from "./types";
import { companyLinksFromHits, type CompanyLinks } from "./company-links";
import { companyAliases, publicResearchUrl, usableCompany } from "./research-attribution";
import {
  publicResearchSearchAvailable, searchPublicResearch,
  type PublicResearchHit, type PublicResearchProviderState,
} from "./public-research-provider.server";

/**
 * Competitor research is company evidence, NOT evidence about the scanned
 * person's behavior. Never append these search snippets to their dossier.
 */
export type CompetitorSelection = { name: string; source: number };

const normalized = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const quote = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const competitiveLanguage = /competitor|alternative|rival|versus|\bvs\.?\b|similar companies|compare|comparison|market peers/i;
const BANNED_NAMES = /^(?:top|best|alternatives|competitors|similar companies|compare|learn more|read more|overview|companies|industry|market|more|view all)$/i;
const NOTE = "Research-backed comparison candidates, not a verified market-share ranking. Confirm current products, geography and customer overlap before relying on a match.";

export function unavailableCompetitiveLandscape(company: string, status: CompetitiveLandscape["status"] = "unavailable"): CompetitiveLandscape {
  return {
    company: company.trim(), status, researchedAt: new Date().toISOString(),
    competitors: [], sourceCount: 0,
    note: status === "company_unresolved"
      ? "Employer not established from the available sources. Add a confirmed company to research its competitors."
      : "No sufficiently supported competitors were established from the available public research. No names were invented.",
  };
}

function textOf(hit: PublicResearchHit): string {
  return [hit.title, hit.description, hit.markdown?.slice(0, 6000)].filter(Boolean).join(" ");
}
function includesName(haystack: string, name: string) {
  const needle = normalized(name);
  return !!needle && (" " + normalized(haystack) + " ").includes(" " + needle + " ");
}

/** Filter only results explicitly about the company and competition. */
export function selectCompetitiveEvidence(company: string, hits: PublicResearchHit[]): PublicResearchHit[] {
  if (!usableCompany(company)) return [];
  const aliases = companyAliases(company).filter(a => normalized(a).length >= 4);
  const seen = new Set<string>();
  return hits.flatMap(hit => {
    const url = publicResearchUrl(hit.url);
    if (!url || !url.startsWith("https://") || seen.has(url)) return [];
    // Title, snippet or the same paragraph must independently connect the
    // target name to competition. Do not combine unrelated fragments into
    // a fabricated relation (e.g. a banking page mentioning Acme in passing).
    const segments = [
      hit.title || "", hit.description || "",
      ...(hit.markdown || "").slice(0, 6000).split(/[.!?\n]+/).slice(0, 30),
    ];
    if (!segments.some(part => competitiveLanguage.test(part) &&
      aliases.some(alias => includesName(part, alias)))) return [];
    seen.add(url);
    return [{ ...hit, url, title: (hit.title || "").slice(0, 180),
      description: (hit.description || "").slice(0, 1200), markdown: hit.markdown?.slice(0, 6000) }];
  }).slice(0, 18);
}

/** Model suggestions can ONLY be promoted when the named competitor is
 * literally in a public source that explicitly compares it with the target. */
export function validateCompetitorSelections(
  company: string, evidence: PublicResearchHit[], candidates: CompetitorSelection[],
): CompetitorMatch[] {
  if (!usableCompany(company)) return [];
  const targetAliases = companyAliases(company).map(normalized);
  const out: CompetitorMatch[] = [];
  const used = new Set<string>();
  for (const c of candidates) {
    if (!c || typeof c.name !== "string" || !Number.isInteger(c.source)) continue;
    const name = c.name.replace(/\s+/g, " ").trim();
    const key = normalized(name);
    const hit = evidence[c.source];
    if (!hit || name.length < 3 || name.length > 75 || key.length < 3 ||
      BANNED_NAMES.test(name) || used.has(key) || targetAliases.some(alias => alias === key ||
        (alias.length >= 5 && (key.includes(alias) || alias.includes(key))))) continue;
    const body = textOf(hit);
    if (!competitiveLanguage.test(body) || !includesName(body, name) ||
      !companyAliases(company).some(alias => includesName(body, alias))) continue;
    const evidenceUrl = publicResearchUrl(hit.url);
    if (!evidenceUrl?.startsWith("https://")) continue;
    used.add(key);
    out.push({
      name, rationale: "Publicly named in a competitor, alternative or market comparison with " + company + ".",
      evidenceUrl, evidenceTitle: (hit.title || new URL(evidenceUrl).hostname).slice(0, 160),
    });
    if (out.length === 3) break;
  }
  return out;
}

/** Extract direct "Company vs Rival" titles without any model expenditure. */
export function comparisonTitleCandidates(company: string, evidence: PublicResearchHit[]): CompetitorSelection[] {
  const aliases = companyAliases(company).filter(a => normalized(a).length >= 4);
  const out: CompetitorSelection[] = [];
  evidence.forEach((hit, source) => {
    const title = (hit.title || "").split(/\s[|•]\s/)[0] || "";
    for (const alias of aliases) {
      const escaped = quote(alias);
      const after = new RegExp("\\b" + escaped + "\\s+(?:vs\\.?|versus)\\s+([A-Za-z0-9][A-Za-z0-9&' .-]{2,60})", "i").exec(title);
      const before = new RegExp("([A-Za-z0-9][A-Za-z0-9&' .-]{2,60})\\s+(?:vs\\.?|versus)\\s+" + escaped + "\\b", "i").exec(title);
      const name = (after?.[1] || before?.[1] || "").replace(/\s+(comparison|reviews?|pricing|features|overview)$/i, "").trim();
      if (name) { out.push({ name, source }); break; }
    }
  });
  return out;
}

/** Constrained extraction from explicitly comparative public text.
 * The scanner does not add an LLM call, token costs, or extra page scrapes. */
export function comparisonListCandidates(company: string, evidence: PublicResearchHit[]): CompetitorSelection[] {
  const aliases = companyAliases(company).filter(a => normalized(a).length >= 4);
  const out: CompetitorSelection[] = [];
  evidence.forEach((hit, source) => {
    // Comparison list passages, not arbitrary adjacent named entities.
    const summary = [hit.description, hit.markdown?.slice(0, 4000)].filter(Boolean).join("\n");
    for (const alias of aliases) {
      const q = quote(alias);
      const patterns = [
        new RegExp("\\b" + q + "(?:'s)?\\s+(?:(?:top|main|direct|biggest|major)\\s+)?(?:competitors|alternatives|rivals)\\s*(?::|are|includes?|such as)\\s*([^.;\\n]{3,210})", "gi"),
        new RegExp("\\b(?:competitors|alternatives|rivals)\\s+(?:of|to|for)\\s+" + q + "\\s*(?::|are|includes?|such as)\\s*([^.;\\n]{3,210})", "gi"),
      ];
      for (const pattern of patterns) {
        for (const m of summary.matchAll(pattern)) {
          const names = (m[1] || "").replace(/^(?:the following|including)\s+/i, "")
            .split(/,\s*|\s+and\s+|\s*&\s+|\s*[|]\s*/i).slice(0, 8);
          for (const raw of names) {
            const name = raw.replace(/^(?:\d+[.)]\s*|including\s+|such as\s+|the\s+)/i, "")
              .replace(/\s+(?:which|that|with|provides?|offer|are|is|has|have)\b.*$/i, "")
              .replace(/[.:\s]+$/g, "").trim();
            if (name.length >= 3 && name.length <= 65 && /[a-z]/i.test(name))
              out.push({ name, source });
          }
        }
      }
    }
  });
  return out;
}

/** Company URL lookup is never a guessed link. Reuse indexed competitor
 * results first, then at most one direct search per confirmed company.
 * A missing URL stays missing rather than displaying a fabricated link. */
export async function researchCompanyLinks(
  company: string, state: PublicResearchProviderState, existing: PublicResearchHit[] = [],
): Promise<CompanyLinks> {
  let links = companyLinksFromHits(company, existing);
  if (!publicResearchSearchAvailable(state) || (links.websiteUrl && links.linkedInUrl)) return links;
  try {
    const hits = await searchPublicResearch(
      '"' + company.replace(/["<>\\]/g, " ").slice(0, 130) + '" official website LinkedIn company',
      state, 10, false,
    );
    const additional = companyLinksFromHits(company, hits);
    links = { websiteUrl: links.websiteUrl || additional.websiteUrl,
      linkedInUrl: links.linkedInUrl || additional.linkedInUrl };
  } catch { /* Keep already corroborated links, if any. */ }
  return links;
}

/** At most three search requests, sharing the scan's existing search-provider
 * state. No new Lovable AI inference calls or page-scrape requests. */
export async function discoverCompetitiveLandscape(
  company: string, state: PublicResearchProviderState,
): Promise<CompetitiveLandscape> {
  const target = company.trim().slice(0, 140);
  if (!usableCompany(target)) return unavailableCompetitiveLandscape(target, "company_unresolved");
  if (!publicResearchSearchAvailable(state)) return unavailableCompetitiveLandscape(target);
  const queries = [
    '"' + target + '" competitors alternatives market',
    '"' + target + '" top direct competitors similar companies',
    '"' + target + '" vs competitors comparison',
  ];
  const results: PublicResearchHit[][] = [];
  // Serial queries are deliberate: the shared provider fallback is capped,
  // and successful first results may be enough without further calls.
  for (const query of queries) {
    if (!publicResearchSearchAvailable(state)) break;
    try { results.push(await searchPublicResearch(query, state, 8, false)); }
    catch { results.push([]); }
    if (selectCompetitiveEvidence(target, results.flat()).length >= 12) break;
  }
  const allHits = results.flat();
  const evidence = selectCompetitiveEvidence(target, allHits);
  const candidates = [...comparisonTitleCandidates(target, evidence), ...comparisonListCandidates(target, evidence)];
  const matches = validateCompetitorSelections(target, evidence, candidates);
  // These link lookups only occur after a company and its candidate
  // competitors were identified, never for unrelated namesakes.
  const companyLinks = await researchCompanyLinks(target, state, allHits);
  const competitors = [];
  for (const match of matches) {
    const links = await researchCompanyLinks(match.name, state, allHits);
    competitors.push({
      ...match,
      ...(links.websiteUrl ? { websiteUrl: links.websiteUrl } : {}),
      ...(links.linkedInUrl ? { linkedInUrl: links.linkedInUrl } : {}),
    });
  }
  return {
    company: target,
    ...(companyLinks.websiteUrl ? { companyWebsiteUrl: companyLinks.websiteUrl } : {}),
    ...(companyLinks.linkedInUrl ? { companyLinkedInUrl: companyLinks.linkedInUrl } : {}),
    status: competitors.length === 3 ? "complete" : "partial",
    researchedAt: new Date().toISOString(), competitors, sourceCount: evidence.length,
    note: competitors.length ? NOTE : "No competitors with attributable comparison evidence were established. No names were invented.",
  };
}
