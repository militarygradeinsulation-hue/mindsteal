/**
 * Broad research selection with provenance gates.
 * Search broadly, analyze only sources with sufficient identity corroboration.
 * This module does NOT infer anyone's health, private mental state, or motives.
 */
import { citesExactLinkedInProfile, linkedInPostBelongsToProfile, linkedInProfileSlug, normalizedPassage } from "./public-source-discovery";

export type ResearchHit = { url: string; title?: string; description?: string; markdown?: string };
export type ResearchAttribution = "exact_linkedin" | "linkedin_post" | "links_exact_linkedin" | "name_and_company" | "name_and_url";
export type ResearchDocument = {
  url: string; title: string; text: string; attribution: ResearchAttribution; score: number;
  evidenceClass?: "page" | "search_excerpt";
};
export type ResearchSelection = {
  analyzed: ResearchDocument[]; pending: ResearchHit[];
  checked: number; rejected: number;
};
const ignored = new Set(["profile holder", "linkedin member", "unknown", "unknown company", "company not provided"]);
const norm = (s: string) => normalizedPassage(s.replace(/\./g, "")).replace(/\s+/g, " ").trim();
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
  let tokens = value.trim().split(/\s+/).filter(Boolean);
  // A separated marketing prefix such as "the-joseph-toney" is not part of
  // the person's name. Remove it only when the remaining slug already has
  // at least two explicit tokens; never split a compact handle like
  // "thejosephtoney" into a guessed identity.
  if (tokens.length >= 3 && tokens[0]?.toLowerCase() === "the") tokens = tokens.slice(1);
  if (tokens.length < 3) return tokens.join(" ");
  const kept = tokens.filter((t, i) => {
    const isEdge = i === 0 || i === tokens.length - 1;
    const suffix = SUFFIX_TOKENS.has(t.toLowerCase());
    // Middle initials ("T.C.", "J") are dropped so authored pages that say
    // "Clayton White" still match "Clayton T.C. White".
    const initials = /^(?:\p{L}\.?){1,3}$/u.test(t) && (t.includes(".") || t.length === 1);
    return isEdge ? !suffix : t.length > 1 && !suffix && !initials;
  });
  return (kept.length >= 2 ? kept : tokens).join(" ");
}
export function usableCompany(value: string): boolean {
  const v = norm(value);
  return v.length >= 4 && !ignored.has(v) &&
    !["linkedin", "founder", "ceo", "owner", "consultant", "director", "entrepreneur", "author", "manager", "executive"].includes(v);
}
/** Brand forms of an employer: "MFR (mfr.io)" → MFR, mfr.io, mfr; "Acquisition.com" → acquisition. */
export function companyAliases(value: string): string[] {
  const raw = value.trim();
  if (!raw) return [];
  const out = new Set<string>([raw]);
  const paren = /^(.*?)\s*\((.+)\)\s*$/.exec(raw);
  const parts = paren ? [paren[1]!, paren[2]!] : raw.split(/\s+[\/|]\s+/);
  for (const p of parts) {
    const t = p.trim();
    if (!t) continue;
    out.add(t);
    const domain = /^([a-z0-9-]+)\.[a-z]{2,}$/i.exec(t.replace(/^https?:\/\/(www\.)?/i, ""));
    if (domain) out.add(domain[1]!);
    const stripped = t.replace(/,?\s+(inc|llc|ltd|corp|corporation|co|company|group|gmbh)\.?$/i, "").trim();
    if (stripped) out.add(stripped);
  }
  return [...out].filter(a => norm(a).length >= 3 && !ignored.has(norm(a)) &&
    !["linkedin", "founder", "ceo", "owner", "consultant", "director", "entrepreneur", "author", "manager", "executive"].includes(norm(a)));
}
function companyPhrase(haystack: string, company: string): boolean {
  return companyAliases(company).some(alias => phrase(haystack, alias));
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
  // A retrieved page is primary evidence. The search description may mention
  // names or roles absent from the page; it must never become page evidence.
  return (h.markdown?.trim() || h.description || "")
    .replace(/\r\n?/g, "\n").trim().slice(0, 24000);
}
export function nameInPublicPath(url: string, name: string): boolean {
  if (!usableProfessionalName(name)) return false;
  try {
    const expected = norm(name);
    // Article/episode slugs frequently wrap the full person's name, e.g.
    // /interview-with-amy-termarsch or /amy-termarsch-story. Match whole
    // normalized name tokens, not arbitrary substrings or a partial surname.
    return new URL(url).pathname.split("/").some(segment => {
      try {
        const normalized = norm(decodeURIComponent(segment));
        return normalized === expected || (" " + normalized + " ").includes(" " + expected + " ");
      } catch { return false; }
    });
  } catch { return false; }
}
function profileMatch(candidateUrl: string, linkedInUrl: string): boolean {
  const a = linkedInProfileSlug(candidateUrl), b = linkedInProfileSlug(linkedInUrl);
  return !!a && a === b;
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
  if (profileMatch(url, linkedInUrl)) {
    attribution = "exact_linkedin"; score = 100;
  } else if (linkedInPostBelongsToProfile(url, linkedInUrl)) {
    attribution = "linkedin_post"; score = 95;
  } else if (citesExactLinkedInProfile(text, linkedInUrl)) {
    attribution = "links_exact_linkedin"; score = 90;
  } else if (
    usableProfessionalName(name) && usableCompany(company) &&
    // Both independent identity markers must appear in page text/title.
    // Name-only matches remain review candidates, not attributable evidence.
    (phrase(title, name) || phrase(text.slice(0, 2600), name)) &&
    // A page titled with the person's name (a personal site or résumé) may
    // list the employer far below the fold; otherwise the employer must
    // appear in the opening 6,500 characters.
    (companyPhrase(title, company) || companyPhrase(text.slice(0, phrase(title, name) ? 24000 : 6500), company)) &&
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
    nameInPublicPath(url, name) &&
    // Body text must mention the full name at its opening, even when the
    // podcast episode's SEO title does not. The title/URL alone is not enough.
    (phrase(title, name) || phrase(text.slice(0, 2600), name)) &&
    /author|writer|speaker|interview|editor|article|profile|about|team|book|podcast|bio|founder|leader|guest|episode|story|staff|people|faculty|contributor|press|news|speakers?/i.test(title + " " + url) &&
    text.length >= 170
  ) {
    attribution = "name_and_url"; score = 60;
  } else return null;
  return { url, title, text, attribution, score, evidenceClass: "page" };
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
  // Save verified source text instead of an introduction-only 2,200-character
  // fragment. LinkedIn career, education and publication sections frequently
  // appear below the fold, after long articles or activity. Preserve literal
  // page material and its URL; never create an inferred source statement.
  return doc.text.slice(0, 24000).trim();
}
