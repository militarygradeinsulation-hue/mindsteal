/**
 * Social Fetch LinkedIn enrichment, using documented REST endpoints rather
 * than treating the hosted MCP URL as a normal GET endpoint.
 * The secret stays on the server. Firecrawl continues to own wider-web search.
 * Social Fetch only runs for authorized workspace requests explicitly opted in
 * by the server handler, never the anonymous public scan funnel.
 */
import type { AutofillSource } from "./autofill.functions";
import type { Dossier } from "./dossier";
import { linkedInProfileSlug } from "./public-source-discovery";

type Obj = Record<string, unknown>;
const obj = (x: unknown): Obj => x && typeof x === "object" && !Array.isArray(x) ? x as Obj : {};
const arr = (x: unknown): Obj[] => Array.isArray(x) ? x.map(obj).filter(v => Object.keys(v).length > 0) : [];
const str = (x: unknown): string => typeof x === "string" ? x.trim() : "";
const val = (x: Obj, ...keys: string[]): string => keys.map(k => str(x[k])).find(Boolean) ?? "";
const safeUrl = (x: unknown): string => {
  try { const u = new URL(str(x)); return u.protocol === "https:" && !u.username && !u.password ? u.toString() : ""; }
  catch { return ""; }
};
const year = (o: unknown): string => {
  const x = obj(o), y = x.year;
  return typeof y === "number" && y >= 1900 && y <= 2100 ? String(y) : "";
};
const years = (o: Obj): string => {
  const start = year(o.start) || year(obj(o.durationParsed).start);
  const end = year(o.end) || year(obj(o.durationParsed).end);
  return [start, end || (o.isCurrent === true ? "Present" : "")].filter(Boolean).join("–");
};
const currentCompany = (p: Obj): string => {
  const positions = arr(p.currentPositions);
  const first = positions[0] ?? arr(p.positions)[0] ?? {};
  return val(first,"organizationName") || val(obj(first.organization),"name") || val(p,"companyName");
};
const trimText = (s: string, max = 900): string => s.replace(/\s+/g, " ").trim().slice(0, max);
const header = (label: string, s: string): string => s ? label + ": " + trimText(s, 1800) : "";

export type SocialFetchStatus = {
  configured: boolean;
  status: "disabled" | "found" | "not_found" | "provider_error" | "identity_mismatch" | "insufficient_credits";
  calls: number;
  creditsCharged: number;
  records: number;
};
export type SocialFetchEnrichment = {
  name: string;
  role: string;
  company: string;
  headline: string;
  about: string;
  photoUrl: string | null;
  posts: string[];
  sources: AutofillSource[];
  dossier: Dossier;
  stats: SocialFetchStatus;
};

const CACHE_TTL = 6 * 60 * 60 * 1000;
const FAIL_TTL = 60 * 1000;
const cache = new Map<string, { expires: number; value: SocialFetchEnrichment | null; stats: SocialFetchStatus }>();
const enabled = (): boolean => !!process.env["SOCIALFETCH_API_KEY"]?.trim();

export const socialFetchAvailable = enabled;

function asDossier(profile: Obj, profileUrl: string, name: string, now: string): Dossier {
  const education = arr(profile.education).flatMap(item => {
    const school = val(item,"schoolName") || val(obj(item.school),"name");
    if (!school) return [];
    const detail = [val(item,"degreeName"),val(item,"fieldOfStudy"),val(item,"description")].filter(Boolean).join(" · ");
    return [{ school, detail: trimText(detail), years: years(item), sourceUrl: profileUrl }];
  });
  const positions = arr(profile.allPositions).length ? arr(profile.allPositions) :
    arr(profile.positions).length ? arr(profile.positions) : arr(profile.currentPositions);
  const career = positions.flatMap(item => {
    const organization = val(item,"organizationName") || val(obj(item.organization),"name");
    if (!organization) return [];
    return [{ organization, title: val(item,"title"), years: years(item), sourceUrl: profileUrl }];
  });
  const uniqueCareer = [...new Map(career.map(row => [row.organization.toLowerCase()+":"+row.title.toLowerCase()+":"+row.years,row])).values()];
  const sources: Dossier["sources"] = [{ url: profileUrl, title: "Social Fetch LinkedIn professional record", kind: "linkedin_connector" }];
  return {
    synthesisStatus: "facts_only", generatedAt: now,
    summary: trimText(val(profile,"summary"),1800), location: val(profile,"locationName","location"),
    education, career: uniqueCareer, businesses: [], links: [{ platform: "LinkedIn", url: profileUrl, note: "Exact LinkedIn handle verified by provider" }],
    topics: [], psychology: { overview: "", motivators: [], workingStyle: [], decisionStyle: [], pressurePoints: [], howToEngage: [] },
    mbti: null, sources, searchedPages: 1,
  };
}

export function projectSocialFetchProfile(
  requestedUrl: string,
  raw: unknown,
  extras: { employment?: unknown; posts?: unknown; comments?: unknown; recommendations?: unknown } = {},
  stats?: Partial<SocialFetchStatus>,
): SocialFetchEnrichment | null {
  const slug = linkedInProfileSlug(requestedUrl);
  const data = obj(raw), p = obj(data.profile);
  if (!slug || data.lookupStatus !== "found" || !Object.keys(p).length) return null;
  const resolvedHandle = val(p,"handle");
  const returnedSlug = linkedInProfileSlug(val(p,"profileUrl"));
  // A different explicit handle is an identity mismatch, not a fuzzy match.
  if (!resolvedHandle && !returnedSlug) return null;
  if (resolvedHandle && resolvedHandle.toLowerCase() !== slug) return null;
  if (returnedSlug && returnedSlug !== slug) return null;
  const canonical = "https://www.linkedin.com/in/" + slug;
  const name = val(p,"fullName") || [val(p,"firstName"),val(p,"lastName")].filter(Boolean).join(" ");
  if (!name || name.trim().split(/\s+/).length < 2) return null;

  const employmentData = obj(extras.employment);
  const grouped = arr(obj(employmentData.employmentHistory).employmentHistory);
  // Separate enrichment may contain more jobs than the top-level profile record.
  const history = grouped.length ? grouped : (arr(p.allPositions).length ? arr(p.allPositions) : arr(p.positions));
  const rawCompany = currentCompany(p) || val(history[0] ?? {},"organizationName");
  const role = val(arr(p.currentPositions)[0] ?? arr(p.positions)[0] ?? {}, "title");
  const sections = [
    header("LinkedIn name",name),header("Professional headline",val(p,"headline")),
    header("About",val(p,"summary")),header("Current company",rawCompany),
    ...history.slice(0,24).map((position,i) => {
      const org = val(position,"organizationName") || val(obj(position.organization),"name");
      return header("Experience "+(i+1),[val(position,"title"),org,years(position),val(position,"description")].filter(Boolean).join(" · "));
    }),
    ...arr(p.education).slice(0,18).map((e,i) => header("Education "+(i+1),
      [val(e,"schoolName"),val(e,"degreeName"),val(e,"fieldOfStudy"),years(e),val(e,"description")].filter(Boolean).join(" · "))),
    ...arr(p.certifications).slice(0,16).map((e,i) => header("Certification "+(i+1),
      [val(e,"title","name"),val(e,"authority"),val(obj(e.organization),"name")].filter(Boolean).join(" · "))),
    ...arr(p.skills).slice(0,36).map(e => header("Skill",val(e,"name","normalizedName"))),
    ...arr(p.publications).slice(0,16).map((e,i) => header("Publication "+(i+1),
      [val(e,"title"),val(e,"publisher"),val(e,"description"),safeUrl(e.url)].filter(Boolean).join(" · "))),
  ].filter(Boolean);

  const sources: AutofillSource[] = [];
  const recordText = "Provider record (third-party structured LinkedIn data; not a verbatim authored statement).\n" +
    sections.join("\n");
  if (sections.length > 1 && recordText.length > 100) sources.push({
    url: canonical, title: "Social Fetch provider record: LinkedIn experience, education and professional facts",
    kind: "linkedin_connector", excerpts: [recordText.slice(0,24000)],
  });

  const entityId = val(p,"entityId");
  const authorMatches = (actor: Obj): boolean => {
    const actorId = val(actor,"entityId");
    const actorUrl = val(actor,"url");
    if (actorId && entityId && actorId !== entityId) return false;
    if (actorUrl && linkedInProfileSlug(actorUrl) !== slug) return false;
    return true;
  };
  const actualPosts: string[] = [];
  for (const activity of arr(obj(extras.posts).activities).slice(0,16)) {
    const text = val(activity,"text");
    if (text.length < 45 || !authorMatches(obj(activity.author))) continue;
    const permalink = safeUrl(activity.url);
    if (!permalink || !/^https:\/\/(www\.)?linkedin\.com\//i.test(permalink)) continue;
    // A repost can show the original author's text. Do not attribute it as a
    // first-person post without its matching author.
    if (Object.keys(obj(activity.repostedBy)).length && !Object.keys(obj(activity.author)).length) continue;
    sources.push({ url: permalink, title: "Social Fetch: authored LinkedIn post", kind: "linkedin_post", excerpts: [text.slice(0,4500)] });
    actualPosts.push(text.slice(0,4500));
  }
  for (const item of arr(obj(extras.comments).comments).slice(0,12)) {
    const comment = obj(item.comment);
    const text = val(comment,"comment");
    const link = safeUrl(comment.permalink) || safeUrl(obj(item.post).url);
    if (text.length < 45 || !link || !authorMatches(obj(comment.author))) continue;
    sources.push({ url: link, title: "Social Fetch: authored LinkedIn comment", kind: "linkedin_post", excerpts: [text.slice(0,4500)] });
  }

  const recommendations = obj(obj(extras.recommendations).recommendations);
  const entries = [
    ...arr(recommendations.received).slice(0,6).map(x => ({ x, type:"Received" })),
    ...arr(recommendations.given).slice(0,6).map(x => ({ x, type:"Given" })),
  ];
  if (entries.length) {
    const block = entries.map(({x,type}) => [type+" LinkedIn recommendation",val(x,"caption"),val(x,"text")].filter(Boolean).join(" · ")).join("\n");
    // Same canonical profile URL: append to the structured provider record,
    // otherwise URL-based source selection would silently drop recommendations.
    if (block.length >= 45 && sources[0]) {
      sources[0].excerpts.push(
        "LinkedIn recommendation records (received = third-party statements, not subject-authored):\n" +
        block.slice(0,9000));
    }
  }

  const photoUrl = safeUrl(p.profilePictureUrl) || arr(p.profilePictures).map(x => safeUrl(x.url)).find(Boolean) || null;
  const now = new Date().toISOString();
  const dossier = asDossier({ ...p, allPositions: history },canonical,name,now);
  const uniqueSources = [...new Map(sources.map(s => [s.url+":"+s.title,s])).values()];
  return {
    name, role, company: rawCompany, headline: val(p,"headline"), about: val(p,"summary"),
    photoUrl, posts: actualPosts, sources: uniqueSources, dossier,
    stats: { configured: true, status: "found", calls: stats?.calls ?? 1,
      creditsCharged: stats?.creditsCharged ?? 0, records: uniqueSources.length },
  };
}

/** Network adapter. Never call for anonymous visitors unless the host explicitly opts in. */
export async function lookupSocialFetchLinkedIn(input: string): Promise<{ record: SocialFetchEnrichment | null; stats: SocialFetchStatus }> {
  const slug = linkedInProfileSlug(input);
  const disabled: SocialFetchStatus = { configured: enabled(), status: "disabled", calls: 0, creditsCharged: 0, records: 0 };
  if (!slug || !enabled()) return { record: null, stats: disabled };
  const cached = cache.get(slug);
  if (cached && cached.expires > Date.now())
    return { record: cached.value, stats: { ...cached.stats, calls: 0, creditsCharged: 0 } };
  const apiKey = process.env["SOCIALFETCH_API_KEY"]!.trim();
  let calls = 0, creditsCharged = 0;
  let status: SocialFetchStatus["status"] = "provider_error";
  let insufficientCredits = false;
  const call = async(path: string): Promise<Obj | null> => {
    calls++;
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 13000);
    try {
      const response = await fetch("https://api.socialfetch.dev" + path, {
        method: "GET", signal: abort.signal,
        headers: { "x-api-key": apiKey, Accept: "application/json" },
      });
      if (response.status === 402) { insufficientCredits = true; return null; }
      if (!response.ok) return null;
      const text = await response.text();
      if (text.length > 1_600_000) return null;
      const envelope = obj(JSON.parse(text));
      creditsCharged += Number.isFinite(Number(obj(envelope.meta).creditsCharged)) ?
        Math.max(0,Number(obj(envelope.meta).creditsCharged)) : 0;
      return obj(envelope.data);
    } catch { return null; }
    finally { clearTimeout(timer); }
  };
  const profile = await call("/v2/linkedin/profiles?handle="+encodeURIComponent(slug));
  let projected: SocialFetchEnrichment | null = null;
  if (profile?.lookupStatus === "not_found") status = "not_found";
  if (profile?.lookupStatus === "found") {
    const p = obj(profile.profile);
    const returnedSlug = linkedInProfileSlug(val(p,"profileUrl"));
    if ((returnedSlug && returnedSlug !== slug) || (val(p,"handle") && val(p,"handle").toLowerCase() !== slug))
      status = "identity_mismatch";
    else {
      const entityId = val(p,"entityId");
      const extra = entityId ? await Promise.all([
        call("/v2/linkedin/people/"+encodeURIComponent(entityId)+"/employment-history"),
        call("/v2/linkedin/people/"+encodeURIComponent(entityId)+"/posts"),
        call("/v2/linkedin/people/"+encodeURIComponent(entityId)+"/comments"),
        call("/v2/linkedin/people/"+encodeURIComponent(entityId)+"/recommendations"),
      ]) : [null,null,null,null];
      projected = projectSocialFetchProfile(input, profile, {
        employment: extra[0], posts: extra[1], comments: extra[2], recommendations: extra[3],
      },{ calls, creditsCharged });
      if (projected) status = "found";
    }
  }
  if (insufficientCredits) status = "insufficient_credits";
  const stats: SocialFetchStatus = { configured: true, status, calls, creditsCharged, records: projected?.sources.length ?? 0 };
  if (projected) projected.stats = stats;
  cache.set(slug, { value: projected, stats, expires: Date.now() + (projected ? CACHE_TTL : FAIL_TTL) });
  return { record: projected, stats };
}
