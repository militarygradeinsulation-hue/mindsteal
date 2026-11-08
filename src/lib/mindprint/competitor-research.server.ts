import { MINDPRINT_TEXT_AI_MODEL } from "./ai-model";
import { readDossierResponse } from "./dossier-response.server";
import { companyAliases, publicResearchUrl, usableCompany } from "./research-attribution";
import {
  publicResearchSearchAvailable, searchPublicResearch,
  type PublicResearchHit, type PublicResearchProviderState,
} from "./public-research-provider.server";

/**
 * Competitor research is company evidence, NOT evidence about the scanned
 * person's behavior. Never append these search snippets to their dossier.
 */
export type CompetitorMatch = {
  name: string;
  rationale: string;
  evidenceUrl: string;
  evidenceTitle: string;
};
export type CompetitiveLandscape = {
  company: string;
  status: "complete" | "partial" | "unavailable" | "company_unresolved";
  researchedAt: string;
  competitors: CompetitorMatch[];
  sourceCount: number;
  note: string;
};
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
    const description = textOf(hit);
    if (!competitiveLanguage.test(description) || !aliases.some(alias => includesName(description, alias))) return [];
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

const extractionSchema = {
  type: "object", additionalProperties: false, required: ["competitors"],
  properties: {
    competitors: {
      type: "array", items: {
        type: "object", additionalProperties: false, required: ["name", "source"],
        properties: { name: { type: "string" }, source: { type: "integer" } },
      },
    },
  },
} as const;

async function modelCandidates(company: string, evidence: PublicResearchHit[]): Promise<CompetitorSelection[]> {
  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey || !evidence.length) return [];
  const sourceText = evidence.map((h, i) =>
    "[" + i + "] " + (h.title || "") + "\nURL: " + h.url +
    "\nSNIPPET: " + (h.description || "").slice(0, 950) +
    "\nPUBLIC PAGE: " + (h.markdown || "").slice(0, 2200)).join("\n\n");
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 18000);
  try {
    const response = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
      method: "POST", signal: abort.signal,
      headers: { "Content-Type": "application/json", "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "fetch" },
      body: JSON.stringify({
        model: MINDPRINT_TEXT_AI_MODEL, store: false, stream: true,
        reasoning: { effort: "low" },
        instructions: "Identify up to three actual company competitors of " + company + " from ONLY the numbered public research extracts. Each company must be literally named in its cited source with an explicit competitor/alternative/versus relationship to " + company + ". Do not derive competitors just because they share an industry. Exclude the target company itself, directories, products unless they are the competing company, and unsupported names. Return an empty list when sources do not establish competitors. Prefer clearly direct commercial competitors. 'Top' is a relevance shortlist, not a market-share claim. Return unique names and exact zero-based source indexes.",
        input: sourceText.slice(0, 19000),
        text: { format: { type: "json_schema", name: "competitor_research", strict: true, schema: extractionSchema } },
      }),
    });
    if (!response.ok) return [];
    const raw = await readDossierResponse(response);
    if (!raw || typeof raw !== "object" || !("competitors" in raw) ||
        !Array.isArray(raw.competitors)) return [];
    return raw.competitors.filter((row: unknown): row is CompetitorSelection =>
      !!row && typeof row === "object" && "name" in row && "source" in row &&
      typeof row.name === "string" && typeof row.source === "number");
  } catch {
    return [];
  } finally { clearTimeout(timer); }
}

/** At most three search requests plus one bounded extraction, sharing the
 * scan's existing Perplexity -> Firecrawl provider state and spending no
 * additional page-scrape quota. */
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
  const evidence = selectCompetitiveEvidence(target, results.flat());
  if (!evidence.length) return unavailableCompetitiveLandscape(target);
  const deterministic = comparisonTitleCandidates(target, evidence);
  let competitors = validateCompetitorSelections(target, evidence, deterministic);
  if (competitors.length < 3) {
    const ai = await modelCandidates(target, evidence);
    competitors = validateCompetitorSelections(target, evidence, [...deterministic, ...ai]);
  }
  return {
    company: target, status: competitors.length === 3 ? "complete" : "partial",
    researchedAt: new Date().toISOString(), competitors, sourceCount: evidence.length,
    note: competitors.length ? NOTE : "Comparison sources were found, but they did not name enough competitors with attributable evidence. No names were invented.",
  };
}
