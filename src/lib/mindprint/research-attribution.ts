/**
 * Broad research selection with provenance gates.
 * Search broadly, analyze only sources with sufficient identity corroboration.
 * This module does NOT infer anyone's health, private mental state, or motives.
 */
import { citesExactLinkedInProfile, linkedInProfileSlug, normalizedPassage } from "./public-source-discovery";

export type ResearchHit = { url: string; title?: string; description?: string; markdown?: string };
export type ResearchAttribution = "exact_linkedin" | "links_exact_linkedin" | "name_and_company" | "name_and_url";
export type ResearchDocument = {
  url: string; title: string; text: string; attribution: ResearchAttribution; score: number;
};
export type ResearchSelection = {
  analyzed: ResearchDocument[]; pending: ResearchHit[];
  checked: number; rejected: number;
};
const ignored = new Set(["profile holder", "linkedin member", "unknown", "unknown company", "company not provided"]);
const norm = (s: string) => normalizedPassage(s).replace(/\s+/g, " ").trim();
export function usableProfessionalName(value: string): boolean {
  const v = norm(value);
  return v.length > 4 && v.split(" ").length >= 2 && !ignored.has(v) && !/^[0-9]+$/.test(v);
}
// Credential/suffix tokens LinkedIn slugs sometimes carry (e.g. "lisa-broderick-mba").
const SUFFIX_TOKENS = new Set(["mba", "cpa", "phd", "md", "esq", "jr", "sr", "ii", "iii", "iv", "pe", "cfa", "pmp", "cissp", "rn", "dds", "dvm", "cfp", "cpc", "shrm", "cisa", "cism"]);
/** A name derived from a URL slug (not typed by a user or read from a page's own displayed
 * title) is the least trustworthy identity source we have, yet it is used verbatim as a quoted
 * search phrase AND as a required substring for every corroboration check downstream. A bare
 * middle initial or trailing credential picked up from the slug ("lisa-a-broderick",
 * "lisa-broderick-mba") then makes that exact-phrase requirement fail against ordinary prose
 * that just says "Lisa Broderick" — silently starving both discovery and triage. Drop a lone
 * middle-position single letter and any known suffix token; keep a real middle name as-is. */
export function simplifySlugDerivedName(value: string): string {
  const tokens = value.trim().split(/\s+/).filter(Boolean);
  if (tokens.length < 3) return tokens.join(" ");
  const kept = tokens.filter((t, i) => {
    const isEdge = i === 0 || i === tokens.length - 1;
    const suffix = SUFFIX_TOKENS.has(t.toLowerCase());
    return isEdge ? !suffix : t.length > 1 && !suffix;
  });
  return (kept.length >= 2 ? kept : tokens).join(" ");
}
export function usableCompany(value: string): boolean {
  const v = norm(value);
  return v.length >= 4 && !ignored.has(v) &&
    !["linkedin", "founder", "ceo", "owner", "consultant", "director", "entrepreneur", "author", "manager", "executive"].includes(v);
}
function phrase(haystack: string, value: string): boolean {
  if (!value) return false;
  return (" " + norm(haystack) + " ").includes(" " + norm(value) + " ");
}
export function publicResearchUrl(value: string): string | null {
  try {
    const u = new URL(value);
    if (!["http:", "https:"].includes(u.protocol) || u.username || u.password || u.port) return null;
    const host = u.hostname.toLowerCase();
    if (!host.includes(".") || host === "localhost" || /\.(?:local|internal|test)$/i.test(host) ||
      /^(?:127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|100\.64\.|::1|\[)/.test(host)) return null;
    u.hash = "";
    u.searchParams.delete("utm_source"); u.searchParams.delete("utm_medium");
    u.searchParams.delete("utm_campaign");
    return u.href;
  } catch { return null; }
}
function textOf(h: ResearchHit) {
  const parts = [h.description, h.markdown].filter(Boolean);
  return parts.join("\n\n").replace(/\r\n?/g, "\n").trim().slice(0, 16000);
}
// A real author/bio URL segment is rarely the bare name alone ("/team/lisa-broderick-ceo",
// "/authors/lisa-broderick-phd") — require the name as a token-bounded substring of the
// segment, not an exact match of the whole segment, while still rejecting a name merely
// buried inside an unrelated long slug via the same space-padded boundary check used
// elsewhere in this file.
function nameInPublicPath(url: string, name: string): boolean {
  if (!usableProfessionalName(name)) return false;
  try {
    const expected = " " + norm(name) + " ";
    return new URL(url).pathname.split("/").some(segment => {
      try { return (" " + norm(decodeURIComponent(segment)) + " ").includes(expected); }
      catch { return false; }
    });
  } catch { return false; }
}
function profileMatch(candidateUrl: string, linkedInUrl: string): boolean {
  const a = linkedInProfileSlug(candidateUrl), b = linkedInProfileSlug(linkedInUrl);
  return !!a && a === b;
}
// LinkedIn is adversarial to automated retrieval: an authwall, login prompt or bot-check page
// can be long enough and clean enough to otherwise pass as "readable" text. The exact submitted
// URL alone is not proof the retrieved text is real profile content — require the resolved name
// to actually appear in it, and reject known sign-in/authwall copy outright.
const LINKEDIN_BLOCK_PATTERN = /sign in to linkedin|join linkedin|log in to linkedin|new to linkedin\?|authwall|checkpoint\/challenge|verify you.?re a human|welcome back/i;
function looksLikeRealLinkedInContent(text: string, title: string, name: string): boolean {
  if (LINKEDIN_BLOCK_PATTERN.test((title + " " + text).slice(0, 600))) return false;
  return !usableProfessionalName(name) || phrase(title, name) || phrase(text.slice(0, 1200), name);
}
export function classifyResearchHit(
  hit: ResearchHit, linkedInUrl: string, name: string, company: string,
): ResearchDocument | null {
  const url = publicResearchUrl(hit.url);
  if (!url) return null;
  const text = textOf(hit);
  const title = (hit.title || url).trim().slice(0, 170);
  if (text.length < 55) return null;
  let attribution: ResearchAttribution;
  let score: number;
  if (profileMatch(url, linkedInUrl) && looksLikeRealLinkedInContent(text, title, name)) {
    attribution = "exact_linkedin"; score = 100;
  } else if (citesExactLinkedInProfile(text, linkedInUrl)) {
    attribution = "links_exact_linkedin"; score = 90;
  } else if (
    usableProfessionalName(name) && usableCompany(company) &&
    // Both independent identity markers must appear in page text/title.
    // Name-only matches remain review candidates, not attributable evidence.
    (phrase(title, name) || phrase(text.slice(0, 2600), name)) &&
    (phrase(title, company) || phrase(text.slice(0, 6500), company)) &&
    // Avoid "John Smith" in a 200-word footer on an unrelated long page:
    // a biography/interview headline identifying the person is preferred.
    text.length >= 170
  ) {
    attribution = "name_and_company"; score = 70;
  } else if (
    // A personal or editorial page with the exact full name in its title
    // AND URL path is a useful, lower-confidence professional source even
    // when LinkedIn publishes no current employer. Do not treat it as
    // verified authorship or a privately disclosed psychological fact.
    usableProfessionalName(name) &&
    phrase(title, name) && nameInPublicPath(url, name) &&
    /author|writer|speaker|interview|editor|article|profile|about|team|book|podcast|bio|founder|leader|staff|people|faculty|directory|contributor|guest|press|news|speakers?/i.test(title + " " + url) &&
    text.length >= 170
  ) {
    attribution = "name_and_url"; score = 60;
  } else return null;
  return { url, title, text, attribution, score };
}
export function selectResearchDocuments(
  hits: ResearchHit[], linkedInUrl: string, name: string, company: string, maxDocs = 22,
): ResearchSelection {
  const analyzed: ResearchDocument[] = [];
  const pending: ResearchHit[] = [];
  const seen = new Set<string>();
  let rejected = 0;
  for (const hit of hits) {
    const url = publicResearchUrl(hit.url);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    const doc = classifyResearchHit(hit, linkedInUrl, name, company);
    if (doc) analyzed.push(doc);
    else { pending.push(hit); rejected++; }
  }
  analyzed.sort((a,b) => b.score - a.score || b.text.length - a.text.length);
  return { analyzed: analyzed.slice(0, maxDocs), pending, checked: seen.size, rejected };
}
export function fallbackResearchExcerpt(doc: ResearchDocument): string {
  // This is a literal segment of retrieved material, never LLM-generated
  // or presented as a direct quotation from the person.
  return doc.text.slice(0, 2200).trim();
}
