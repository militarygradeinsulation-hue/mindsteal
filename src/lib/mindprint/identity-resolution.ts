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

/** Obituary and memorial pages. A prospect is a living person, so a memorial
 * page under the same name is a namesake unless it links their exact profile. */
const MEMORIAL_HOST = /(?:^|\.)(?:legacy\.com|dignitymemorial\.com|tributearchive\.com|everloved\.com|forevermissed\.com|echovita\.com|findagrave\.com|obituaries\.com)$/i;
const MEMORIAL_TEXT = /\b(?:obituary|obituaries|passed away|in loving memory|celebration of life|funeral (?:service|home)|visitation will be held|survived by|predeceased)\b/i;
export function memorialPage(url: string | undefined, text: string): boolean {
  let host = "";
  try { host = url ? new URL(/^https?:/i.test(url) ? url : "https://" + url).hostname : ""; } catch { host = ""; }
  return MEMORIAL_HOST.test(host) || MEMORIAL_TEXT.test((text || "").slice(0, 4000));
}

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
const ROLE_WORD = /\b(?:founder|co-?founder|ceo|cfo|cto|coo|cmo|cro|president|director|manager|partner|vp|vice|chief|officer|head|lead|engineer|owner|principal|consultant|advisor|adviser|coach|analyst|associate|specialist|executive|chair|chairman|member|architect|attorney|lawyer|counsel|broker|agent|professor|teacher|host|editor|writer|designer|developer|scientist|physician|therapist|counselor|nurse|strategist|investor|board)\b/i;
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
      if (/'s\b|\b(?:https?|www)\b/i.test(role) || role.split(/\s+/).length > 12 || !ROLE_WORD.test(role)) continue;
      let tail = m[2]!;
      const cut = stop.exec(tail);
      if (cut) tail = tail.slice(0, cut.index);
      tail = tail.trim();
      let organization = tail, location: string | undefined;
      const loc = /^(.*?)\s+((?:[A-Z][a-z]+\s?){1,3},\s*(?:[A-Z][a-z]+\s?){1,3}(?:,\s*(?:[A-Z][a-z]+\s?){1,3})?)$/.exec(tail);
      if (loc) { organization = loc[1]!.trim(); location = loc[2]!.trim(); }
      organization = organization.replace(/https?:\/\/\S*/g, " ").replace(/,\s*(?:a|an|the)\s.*$/i, "").replace(/[,\s]+$/, "").split(/\s+/).slice(0, 6).join(" ").trim();
      if (role.length < 3 || organization.length < 2 || /^(?:the|a|an|this|that|least|most|all|our|their|his|her|its|large|home|work)\b/i.test(organization)) continue;
      out.push({ role, organization, ...(location ? { location } : {}), quote: m[0].trim().slice(0, 240) });
    }
  }
  return out;
}

const GENERIC = new Set("linkedin founder cofounder co-founder ceo president director company business marketing sales group partners partner inc llc ltd corp podcast episode university united states america american january february march april may june july august september october november december monday tuesday wednesday thursday friday saturday sunday the this that with from about home team about contact privacy terms login sign learn more read view follow share email phone google apple spotify youtube facebook instagram twitter amazon music show guest guests speaker speakers profile profiles experience education skills connections people search executive vice chief officer manager senior global international national north south east west new check website title browse they published description subscribe will what find time today person roles primary related other free five location area development live life your required never create communication insights mindset health leaders change managing board community investor angel".split(" "));
/** Proper nouns (brands, places, schools) that can tie two pages to one person. */
export function properNouns(text: string, exclude: string[] = []): Set<string> {
  const skip = new Set(exclude.flatMap(e => e.toLowerCase().split(/\s+/)));
  const out = new Set<string>();
  // Mid-sentence capitals only (after a lowercase word or comma): skips headings, nav and sentence starts.
  for (const m of (text || "").matchAll(/(?<=[a-z,] )([A-Z][a-zA-Z0-9&'-]{3,})\b/g)) {
    const w = m[1]!.toLowerCase().replace(/'s$/, "");
    if (!GENERIC.has(w) && !skip.has(w)) out.add(w);
  }
  return out;
}

const STRONG = /^(?:Exact-profile-linked page|Name \+ company corroborated|Public LinkedIn excerpt|Public website linked to this profile)/i;
function anchorText(mp: Mindprint): { orgs: string[]; text: string } {
  const s = mp.subject;
  const orgs = usableCompany(s.company || "") ? companyAliases(s.company) : [];
  const slug = s.linkedinUrl ? linkedInProfileSlug(s.linkedinUrl) : "";
  // The exact LinkedIn search preview is the user's chosen identity, even if it
  // is not evidence. Its headline tells us which namesake they meant.
  const preview = (mp.sources ?? []).filter(src => slug && src.url && linkedInProfileSlug(src.url) === slug).map(src => src.text).join(" ");
  // Strongly attributed pages (exact-profile links, name + employer, user-supplied text) are anchors too.
  const bound = (mp.sources ?? []).filter(src => !WEAK_ATTRIBUTION.test(src.name) && !isResearchSearchPreview(src) &&
    (STRONG.test(src.name) || src.observationType === "user_provided" || src.type === "linkedin_manual")).map(src => src.text.slice(0, 8000)).join(" ");
  const text = [s.company, s.role, s.headline, s.location, preview, bound].filter(v => v && !/not provided/i.test(v)).join(" ");
  for (const c of [...headlineCandidates(s.name, preview), ...headlineCandidates(s.name, bound)]) orgs.push(...companyAliases(c.organization));
  return { orgs: [...new Set(orgs)], text };
}

export function resolveIdentity(mp: Mindprint): IdentityResolution {
  const confirmed = new Set<string>(), rejected = new Set<string>();
  const weak = (mp.sources ?? []).filter(s => WEAK_ATTRIBUTION.test(s.name) && !isResearchSearchPreview(s) && s.text?.trim());
  if (!weak.length) return { confirmed, rejected, candidates: [], ambiguous: false };
  const anchor = anchorText(mp);
  const slug = mp.subject.linkedinUrl ? linkedInProfileSlug(mp.subject.linkedinUrl) : "";
  const anchorNouns = properNouns(anchor.text, [mp.subject.name]);
  const perSource = new Map<string, Omit<IdentityCandidate, "sourceUrls">[]>();
  for (const src of weak) perSource.set(src.id, headlineCandidates(mp.subject.name, src.text));

  for (const src of weak) {
    const cands = perSource.get(src.id)!;
    const linksProfile = !!slug && src.text.toLowerCase().includes(`linkedin.com/in/${slug.toLowerCase()}`);
    const sharesOrg = anchor.orgs.some(o => has(src.text, o));
    if (linksProfile) { confirmed.add(src.id); continue; }
    if (memorialPage(src.url, src.text)) { rejected.add(src.id); continue; }
    if (sharesOrg) { confirmed.add(src.id); continue; }
    // A page whose headline names only other employers is a namesake.
    const conflicts = anchor.orgs.length > 0 && cands.length > 0 && !cands.some(c => anchor.orgs.some(o => has(c.organization, o) || has(o, c.organization)));
    if (conflicts) { rejected.add(src.id); continue; }
    // No conflict: two shared proper nouns (brands, schools, places) tie the page to the subject.
    const page = properNouns(src.text.slice(0, 6000), [mp.subject.name]);
    let shared = 0;
    for (const w of anchorNouns) if (page.has(w) && ++shared >= 2) break;
    if (shared >= 2) confirmed.add(src.id);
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
export function namesakeWeakPages(name: string, company: string, pages: { url: string; text: string }[],
  anchor: { slug?: string; text?: string } = {}): Set<string> {
  const drop = new Set<string>();
  const orgs = usableCompany(company) ? companyAliases(company) : [];
  const linksProfile = (t: string) => !!anchor.slug && t.toLowerCase().includes(`linkedin.com/in/${anchor.slug.toLowerCase()}`);
  const anchorNouns = properNouns([company, anchor.text ?? ""].join(" "), [name]);
  const sharedNouns = (t: string) => { const page = properNouns(t.slice(0, 6000), [name]); let n = 0; for (const w of anchorNouns) if (page.has(w)) n++; return n; };
  for (const p of pages) {
    if (linksProfile(p.text)) continue;
    // A memorial page under the same name is never the prospect.
    if (memorialPage(p.url, p.text)) { drop.add(p.url); continue; }
    if (!orgs.length || orgs.some(o => has(p.text, o))) continue;
    // Known employer not on the page: a headline naming another employer, or a
    // page with nothing in common with the subject (an author page in another
    // field), is a namesake.
    if (headlineCandidates(name, p.text.slice(0, 6000))[0] || sharedNouns(p.text) < 2) drop.add(p.url);
  }
  return drop;
}

/**
 * People-search and contact-data brokers. They hold home addresses, phone numbers and
 * emails, carry no professional voice, and mix namesakes. Never retrieved, never evidence.
 */
const PERSON_DATA_HOSTS = /(?:^|\.)(?:whitepages|idcrawl|spokeo|beenverified|truepeoplesearch|fastpeoplesearch|radaris|peoplefinders|intelius|mylife|instantcheckmate|truthfinder|peekyou|thatsthem|clustrmaps|nuwber|signalhire|contactout|lusha|rocketreach|growjo|zoominfo|leadiq|datanyze|uplead|kaspr|getprospect|anymailfinder|snov|upscrape|wiza|followers|usphonebook|411|addresses|publicrecordsnow|persopo|peoplelooker|familytreenow|cyberbackgroundchecks|voterrecords|arrests|mugshots)\.(?:com|co|org|net|io|fyi|ai)$/i;
export function personDataBrokerUrl(url?: string): boolean {
  if (!url) return false;
  try { const host=new URL(/^[a-z][a-z0-9+.-]*:/i.test(url.trim())?url.trim():"https://"+url.trim()).hostname.replace(/^www\./, "");
    if(/(?:^|\.)(?:apollo\.io|seamless\.ai|hunter\.io|adapt\.io)$/i.test(host))return true;
    return PERSON_DATA_HOSTS.test(new URL(/^[a-z][a-z0-9+.-]*:/i.test(url.trim())?url.trim():"https://"+url.trim()).hostname.replace(/^www\./, "")); } catch { return false; }
}
