import type { Mindprint, SourceDocument } from "./types";
import { companyAliases, usableCompany } from "./research-attribution";
import { isResearchSearchPreview } from "./research-source-provenance";
import { linkedInProfileSlug } from "./public-source-discovery";

/**
 * Identity resolution for weakly attributed pages.
 *
 * "Name + author page URL match" means only that the name is in the URL path.
 * Directory pages (Equilar, Village, ZoomInfo...) routinely describe namesakes,
 * so a report built from two such pages can merge two different people.
 * A weak page is promoted to evidence only when it shares an identity anchor
 * (employer, role or the exact LinkedIn URL) with the subject. Pages that name
 * a different employer than every anchor are rejected as namesakes.
 */

export const WEAK_ATTRIBUTION = /review attribution|name \+ author page url match/i;

export type IdentityCandidate = {
  role: string;
  organization: string;
  location?: string;
  quote: string;
  sourceUrls: string[];
};

export type IdentityResolution = {
  /** Weak source ids that share an anchor with the subject. */
  confirmed: Set<string>;
  /** Weak source ids that describe someone else. */
  rejected: Set<string>;
  /** Distinct people found on weak pages when no anchor could choose between them. */
  candidates: IdentityCandidate[];
  ambiguous: boolean;
};

const norm = (s: string) => ` ${(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
const has = (hay: string, needle: string) => needle.trim().length >= 3 && norm(hay).includes(norm(needle));
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Name variants that appear on directory pages ("Nick" ↔ "Nicholas"). */
export function nameVariants(name: string): string[] {
  const parts = name.trim().split(/\s+/);
  if (parts.length < 2) return [name.trim()].filter(Boolean);
  const first = parts[0]!, last = parts[parts.length - 1]!;
  const nick: Record<string, string[]> = {
    nicholas: ["nick", "nic"], nick: ["nicholas"], michael: ["mike"], mike: ["michael"], william: ["will", "bill"],
    robert: ["rob", "bob"], james: ["jim", "jamie"], joseph: ["joe"], joe: ["joseph"], christopher: ["chris"], chris: ["christopher"],
    daniel: ["dan"], dan: ["daniel"], matthew: ["matt"], matt: ["matthew"], anthony: ["tony"], tony: ["anthony"],
    jennifer: ["jen", "jenny"], elizabeth: ["liz", "beth"], katherine: ["kate", "katie"], alexander: ["alex"], alex: ["alexander"],
    benjamin: ["ben"], ben: ["benjamin"], samuel: ["sam"], sam: ["samuel"], thomas: ["tom"], tom: ["thomas"], richard: ["rick", "rich"],
    andrew: ["andy", "drew"], steven: ["steve"], stephen: ["steve"], david: ["dave"], jonathan: ["jon"], timothy: ["tim"],
  };
  const firsts = [first, ...(nick[first.toLowerCase()] ?? []).map(n => n[0]!.toUpperCase() + n.slice(1))];
  return [...new Set(firsts.map(f => `${f} ${last}`))];
}

/** "Nick Hunter Vice President, Platform Solutions & AI at Rise Growth Partners" → role + org. */
export function headlineCandidates(name: string, text: string): Omit<IdentityCandidate, "sourceUrls">[] {
  const out: Omit<IdentityCandidate, "sourceUrls">[] = [];
  const flat = (text || "").replace(/[#*_\\[\]()]+/g, " ").replace(/\s+/g, " ");
  const variants = nameVariants(name);
  const stop = new RegExp(`\\s(?:Updated|Featured|Search|Request|Sign|Log|View|Profile|LinkedIn|where|who|since|from|and is|Executive|Biography|Connections|${variants.map(escape).join("|")})\\b|[.;|•·]|\\s-\\s`, "i");
  for (const variant of variants) {
    const re = new RegExp(`${escape(variant)}\\s*(?:is\\s+(?:the|a|an)\\s+|,\\s*|[-–—|:]\\s*)?([^.;|]{3,90}?)\\s+(?:at|@)\\s+([^.;|]{2,140})`, "g");
    for (const m of flat.matchAll(re)) {
      const role = m[1]!.replace(/[,\s]+$/, "").trim();
      if (/'s\b|\b(?:https?|www)\b/i.test(role) || role.split(/\s+/).length > 12) continue;
      let tail = m[2]!;
      const cut = stop.exec(tail);
      if (cut) tail = tail.slice(0, cut.index);
      tail = tail.trim();
      let organization = tail, location: string | undefined;
      const loc = /^(.*?)\s+((?:[A-Z][a-z]+\s?){1,3},\s*(?:[A-Z][a-z]+\s?){1,3}(?:,\s*(?:[A-Z][a-z]+\s?){1,3})?)$/.exec(tail);
      if (loc) { organization = loc[1]!.trim(); location = loc[2]!.trim(); }
      organization = organization.replace(/[,\s]+$/, "").split(/\s+/).slice(0, 6).join(" ");
      if (role.length < 3 || organization.length < 2 || /^(?:the|a|an|this|that)$/i.test(organization)) continue;
      out.push({ role, organization, ...(location ? { location } : {}), quote: m[0].trim().slice(0, 240) });
    }
  }
  return out;
}

function anchorText(mp: Mindprint): { orgs: string[]; text: string } {
  const s = mp.subject;
  const orgs = usableCompany(s.company || "") ? companyAliases(s.company) : [];
  const slug = s.linkedinUrl ? linkedInProfileSlug(s.linkedinUrl) : "";
  // The exact LinkedIn search preview is the user's chosen identity, even if it
  // is not evidence. Its headline tells us which namesake they meant.
  const preview = mp.sources.filter(src => slug && src.url && linkedInProfileSlug(src.url) === slug).map(src => src.text).join(" ");
  const text = [s.company, s.role, s.headline, s.location, preview].filter(v => v && !/not provided/i.test(v)).join(" ");
  for (const c of headlineCandidates(s.name, preview)) orgs.push(...companyAliases(c.organization));
  return { orgs: [...new Set(orgs)], text };
}

export function resolveIdentity(mp: Mindprint): IdentityResolution {
  const confirmed = new Set<string>(), rejected = new Set<string>();
  const weak = mp.sources.filter(s => WEAK_ATTRIBUTION.test(s.name) && !isResearchSearchPreview(s) && s.text?.trim());
  if (!weak.length) return { confirmed, rejected, candidates: [], ambiguous: false };
  const anchor = anchorText(mp);
  const slug = mp.subject.linkedinUrl ? linkedInProfileSlug(mp.subject.linkedinUrl) : "";
  const perSource = new Map<string, Omit<IdentityCandidate, "sourceUrls">[]>();
  for (const src of weak) perSource.set(src.id, headlineCandidates(mp.subject.name, src.text));

  for (const src of weak) {
    const cands = perSource.get(src.id)!;
    const linksProfile = !!slug && src.text.toLowerCase().includes(`linkedin.com/in/${slug.toLowerCase()}`);
    const sharesOrg = anchor.orgs.some(o => has(src.text, o));
    if (linksProfile || sharesOrg) { confirmed.add(src.id); continue; }
    // A page whose headline names only other employers is a namesake.
    if (anchor.orgs.length && cands.length && !cands.some(c => anchor.orgs.some(o => has(c.organization, o) || has(o, c.organization)))) rejected.add(src.id);
  }

  // No anchor: group weak pages by employer. One group = one person; several = ambiguous.
  const open = weak.filter(s => !confirmed.has(s.id) && !rejected.has(s.id));
  const groups: IdentityCandidate[] = [];
  for (const src of open) {
    for (const c of perSource.get(src.id)!.slice(0, 1)) {
      const g = groups.find(x => has(x.organization, c.organization) || has(c.organization, x.organization));
      if (g) { if (src.url && !g.sourceUrls.includes(src.url)) g.sourceUrls.push(src.url); }
      else groups.push({ ...c, sourceUrls: src.url ? [src.url] : [] });
    }
  }
  const ambiguous = groups.length > 1 || (open.length > 1 && groups.length === 0);
  if (!anchor.orgs.length && groups.length === 1 && open.length >= 2 && open.every(s => perSource.get(s.id)!.length)) {
    // Two or more weak pages agree on one employer: treat as one identity.
    open.forEach(s => confirmed.add(s.id));
  } else {
    open.forEach(s => rejected.add(s.id));
  }
  return { confirmed, rejected, candidates: confirmed.size ? [] : groups, ambiguous };
}

/** Per-mindprint memo so pure renders do not re-run regexes. */
const memo = new WeakMap<Mindprint, IdentityResolution>();
export function identityFor(mp: Mindprint): IdentityResolution {
  let r = memo.get(mp);
  if (!r) { r = resolveIdentity(mp); memo.set(mp, r); }
  return r;
}

export function weakSourceAccepted(source: SourceDocument, mp?: Mindprint): boolean {
  if (!WEAK_ATTRIBUTION.test(source.name)) return true;
  return !!mp && identityFor(mp).confirmed.has(source.id);
}

/**
 * Scan-time namesake filter for name-in-URL pages, before AI synthesis.
 * With a known employer, drop pages whose headline names only other employers and never
 * mention it. With no employer, keep them: the report's IdentityPicker lets the owner choose.
 */
export function namesakeWeakPages(name: string, company: string, pages: { url: string; text: string }[]): Set<string> {
  const drop = new Set<string>();
  const orgs = usableCompany(company) ? companyAliases(company) : [];
  const heads = pages.map(p => ({ url: p.url, text: p.text, c: headlineCandidates(name, p.text.slice(0, 6000))[0] }));
  if (orgs.length) {
    for (const h of heads) if (h.c && !orgs.some(o => has(h.text, o))) drop.add(h.url);
  }
  return drop;
}
