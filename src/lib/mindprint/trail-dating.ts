/**
 * Evidence-based placement for Life Trail records that have no event date.
 * Every placement quotes the exact saved line it relies on. Capture dates are
 * never used. Nothing is estimated from vocabulary or averages.
 */
import type { Mindprint, SourceDocument } from "./types";
import { isIdentityBoundSource, normalizedText } from "./facts-only";
import { personDataBrokerUrl } from "./identity-resolution";

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};
const MONTH = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const YEAR = "((?:19|20)\\d{2})";
const OPEN = "(present|now|current|today)";
const thisYear = () => new Date().getFullYear();
const pad = (n: number) => String(n).padStart(2, "0");
const month = (name: string) => MONTHS[name.toLowerCase().slice(0, name.toLowerCase().startsWith("sept") ? 4 : 3)] ?? MONTHS[name.toLowerCase().slice(0, 3)];
const NAMES = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export type Span = { start: string; end?: string; open?: boolean; label: string; quote: string };

/** Human label for "2016-10" → "Oct 2016". */
export function monthLabel(v?: string) {
  if (!v) return "";
  const [y, m] = v.split("-");
  return m ? NAMES[Number(m)] + " " + y : y;
}
const valid = (start: string, end?: string) => {
  const y = Number(start.slice(0, 4));
  if (!y || y > thisYear() || y < 1940) return false;
  return !end || end.localeCompare(start) >= 0;
};
const span = (start: string, end: string | undefined, open: boolean, quote: string): Span | undefined =>
  valid(start, end)
    ? { start, end, open, quote, label: monthLabel(start) + (open ? " – present" : end && end !== start ? " – " + monthLabel(end) : "") }
    : undefined;

/** A date range written inside the text itself: "(October 2016 - September 2019)",
 * "2016-10 - 2024-09", "June 1996 - Present", "1992 - 1996". */
export function statedSpan(text: string): Span | undefined {
  const t = text.replace(/[–—]/g, "-").replace(/\s+to\s+/gi," - ");
  if (/\b(?:revenue|budget|forecast|plan|target|goal)\b/i.test(t)) return undefined;
  const stamp = /^(?:(?:19|20)\d\d(?:-(?:0[1-9]|1[0-2])(?:-\d\d)?)?|[a-z]+\.?\s+(?:19|20)\d\d)$/i;
  const pair = /\b((?:[a-z]+\.?\s+)?(?:19|20)\d\d(?:-\d\d(?:-\d\d)?)?)\s+-\s+((?:[a-z]+\.?\s+)?(?:19|20)\d\d(?:-\d\d(?:-\d\d)?)?|present|now|today|current)\b/i.exec(t);
  if(pair){
    const parse=(value:string)=>{
      const v=value.replace(/\./g,"").split(/\s+/);
      if(v.length===2&&month(v[0])) return v[1]+"-"+pad(month(v[0]));
      if(!stamp.test(value)||!/^\d/.test(value))return "";
      if(value.length===10&&(!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value))return "";
      return value;
    };
    const a=parse(pair[1]),b=parse(pair[2]),open=/^(present|now|today|current)$/i.test(pair[2]);
    if(a&&(b||open))return span(a,b||undefined,open,pair[0]);
  }
  let m = new RegExp("\\b" + MONTH + "\\.?\\s+" + YEAR + "\\s*-\\s*(?:" + MONTH + "\\.?\\s+" + YEAR + "|" + OPEN + ")", "i").exec(t);
  if (m) {
    const start = m[2] + "-" + pad(month(m[1]));
    return m[5] ? span(start, undefined, true, m[0]) : span(start, m[4] + "-" + pad(month(m[3])), false, m[0]);
  }
  m = new RegExp("\\b" + YEAR + "-(0[1-9]|1[0-2])\\s*-\\s*(?:" + YEAR + "-(0[1-9]|1[0-2])|" + OPEN + ")", "i").exec(t);
  if (m) return m[5] ? span(m[1] + "-" + m[2], undefined, true, m[0]) : span(m[1] + "-" + m[2], m[3] + "-" + m[4], false, m[0]);
  m = new RegExp("\\b" + YEAR + "\\s*-\\s*(?:" + YEAR + "|" + OPEN + ")\\b", "i").exec(t);
  if (m && !/\b(?:revenue|budget|forecast|plan|target|goal)\b/i.test(t))
    return m[3] ? span(m[1], undefined, true, m[0]) : span(m[1], m[2], false, m[0]);
  return undefined;
}

export type RoleSpan = Span & { title: string; org: string; sourceKey: string; sourceName: string; url?: string; education?: boolean };
const HEADINGS = /^(?:about|contact details|employment history|experience|education|skills|summary|work|profile|languages|certifications|interests|people also viewed|activity)$/i;
const tidy = (s: string) => s.replace(/\*\*/g, "").replace(/\s+/g, " ").trim();

/** Saved sources a Life Trail placement may cite: identity-bound professional
 * text, never meeting notes, owner observations or contact-data brokers. */
export function datingSources(mp: Mindprint): SourceDocument[] {
  return (mp.sources ?? []).filter(
    (s) =>
      typeof s.text === "string" &&
      s.id !== "src_owner_observations" &&
      !["meeting_notes", "meeting_transcript"].includes(s.type) &&
      !personDataBrokerUrl(withScheme(s.url)) &&
      isIdentityBoundSource(s, mp),
  );
}
export const withScheme = (url?: string) =>
  !url ? url : /^[a-z][a-z0-9+.-]*:/i.test(url) ? url : "https://" + url.replace(/^\/+/, "");

/** Dated role and education lines in saved profile records. */
export function roleSpans(mp: Mindprint): RoleSpan[] {
  const out: RoleSpan[] = [];
  for (const s of datingSources(mp)) {
    // Resume exports often separate position, employer and dates onto three lines.
    const lines=s.text.slice(0,120000).split(/\r?\n/).map(tidy).filter(Boolean);
    if(["linkedin_manual","linkedin_connector","profile_export","resume"].includes(s.type)){
      for(let i=2;i<lines.length;i++){
        const range=lines[i].split("·")[0].trim();
        if(!/^(?:[A-Za-z]{3,9}\.?\s+)?(?:19|20)\d\d\b/.test(range)||range.includes(":"))continue;
        const period=statedSpan(range);
        if(!period)continue;
        const first=lines[i-2],second=lines[i-1].split("·")[0].trim();
        if([first,second].some(v=>v.length<2||v.length>110||HEADINGS.test(v)||/[:#@]|\d{4}/.test(v)))continue;
        const education=/\b(university|college|school|academy|institute)\b/i.test(first)&&/\b(master|bachelor|doctor|degree|mba|bs|ba|phd|ms)\b/i.test(second);
        if(!education&&!/\b(manager|officer|founder|director|associate|engineer|specialist|president|analyst|consultant|partner|lead|head|advisor|ceo|coo|cfo|cto|owner|executive|supervisor|designer|developer|coordinator|assistant)\b/i.test(first))continue;
        out.push({...period,title:education?second:first,org:education?first:second,education,sourceKey:"saved:"+s.id,sourceName:s.name,url:withScheme(s.url),quote:lines.slice(i-2,i+1).join("\n")});
      }
    }
    let org = "";
    let section = "";
    for (const raw of s.text.slice(0, 120000).split(/\r?\n/)) {
      const line = tidy(raw);
      if (!line || line.length > 260) continue;
      const head = /^#{2,4}\s+\[?([^\]]+?)\]?(?:\([^)]*\))?\s*$/.exec(line);
      if (head) {
        const name = tidy(head[1]);
        if (HEADINGS.test(name)) {
          section = name.toLowerCase();
          org = "";
        } else org = name;
        continue;
      }
      const base = { sourceKey: "saved:" + s.id, sourceName: s.name, url: withScheme(s.url) };
      // Provider record: "- 2016-10 - 2019-09: board chair" under "### [Organization]".
      const provider = /^[-*]?\s*((?:19|20)\d{2}-\d{2}\s*-\s*(?:(?:19|20)\d{2}-\d{2}|now|present))\s*:\s*(.{3,90})$/i.exec(line);
      if (provider && org) {
        const sp = statedSpan(provider[1]);
        if (sp) out.push({ ...sp, ...base, quote: line + " (" + org + ")", title: tidy(provider[2]), org });
        continue;
      }
      // "Board Chair @ Golden Harvest Food Bank (October 2016 - September 2019)"
      const at = /^[-*]?\s*(.{3,90}?)\s+(?:@|at)\s+(.{3,100}?)\s*[(|·,]\s*([^)]{4,40})\)?\s*$/i.exec(line);
      if (at) {
        const sp = statedSpan(at[3]);
        if (sp) out.push({ ...sp, ...base, quote: line, title: tidy(at[1]), org: tidy(at[2]) });
        continue;
      }
      // "- University of Alabama: master of business administration (1992 - 1996)"
      const edu = /^[-*]\s*(.{3,90}?):\s*(.{3,160}?)\s*\(([^)]{4,30})\)\s*$/.exec(line);
      if (edu && (section === "education" || /\b(?:university|college|school|institute|academy)\b/i.test(edu[1]))) {
        const sp = statedSpan(edu[3]);
        if (sp) out.push({ ...sp, ...base, quote: line, title: tidy(edu[2]), org: tidy(edu[1]), education: true });
      }
    }
  }
  return out;
}

const STOP = new Set(["the", "inc", "llc", "ltd", "co", "company", "corp", "corporation", "group", "of", "and", "&"]);
const orgCore = (org: string) =>
  normalizedText(org)
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP.has(w))
    .slice(0, 2)
    .join(" ");

/** The dated role line that names this record's title and organization. The
 * longest matching title wins; equal matches with different dates conflict. */
export function matchRoleSpan(text: string, spans: readonly RoleSpan[], title = ""): { spans: RoleSpan[]; conflict: boolean } {
  const n = normalizedText(text);
  const words = new Set(n.split(/[^\p{L}\p{N}]+/u));
  const own = normalizedText(title.split(/[;|]/)[0] ?? "");
  const atOrg = spans.filter((s) => {
    const core = orgCore(s.org);
    return core.length >= 3 && normalizedText(s.title).length >= 3 && core.split(" ").every((w) => words.has(w));
  });
  let hits = atOrg.filter((s) => n.includes(normalizedText(s.title)));
  // "Board member" also names the dated line "red cross board member".
  if (!hits.length && own.length >= 5) hits = atOrg.filter((s) => new RegExp("\\b" + own.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b").test(normalizedText(s.title)));
  if (!hits.length) return { spans: [], conflict: false };
  const best = Math.max(...hits.map((h) => h.title.length));
  const top = hits.filter((h) => h.title.length === best);
  const starts = new Set(top.map((h) => h.start.slice(0, 7)));
  return { spans: top, conflict: starts.size > 1 };
}


/** Find the date range of the role that actually contains a saved responsibility.
 * A common source alone is NOT enough: the exact excerpt must occur inside
 * the corresponding role block, or explicitly name an unambiguous role. */
export function roleContextFor(doc:SourceDocument, excerpt:string, spans:readonly RoleSpan[]):RoleSpan[] {
  const norm=(s:string)=>normalizedText(s.replace(/\[([^\]]+)\]\([^)]*\)/g,"$1").replace(/[*_#]/g,"")).replace(/[^\p{L}\p{N}]+/gu," ").trim();
  const q=norm(excerpt);
  if(q.length<18||q.split(" ").length<4)return [];
  const own=spans.filter(s=>s.sourceKey==="saved:"+doc.id&&!s.education);
  if(!own.length)return [];
  const lines=doc.text.slice(0,180000).split(/\r?\n/);
  const clean=lines.map(norm);
  const results:RoleSpan[]=[];
  const roleAt=(i:number)=>{
    const line=lines[i];
    const dates=statedSpan(line);
    if(!dates)return [];
    return own.filter(s=>s.start===dates.start&&s.end===dates.end&&!!s.open===!!dates.open&&clean[i].includes(norm(s.title)));
  };
  // A subsequent heading, dated role, or date-bearing title ends the block.
  const barrier=(i:number)=>/^\s*#{1,6}\s/.test(lines[i])||roleAt(i).length>0||
    (/^\s*[-*]?\s*(?:19|20)\d{2}-\d{2}\s*[-–—]/.test(lines[i])&&!!statedSpan(lines[i]))||
    /^\s*(?:education|skills|certifications|activity|volunteering|recommendations|contact details|employment history|experience)\s*:?\s*$/i.test(lines[i]);
  for(let i=0;i<lines.length;i++){
    // Permit a wrapped bullet; never match a passage merely by common words.
    const combined=clean.slice(i,i+3).join(" ");
    if(!clean[i]||!combined.includes(q)||!q.startsWith(clean[i].split(" ").slice(0,Math.min(3,clean[i].split(" ").length)).join(" "))&&!clean[i].includes(q))continue;
    for(let j=i;j>=Math.max(0,i-100);j--){
      const hits=roleAt(j);
      if(hits.length){results.push(...hits);break;}
      if(j!==i&&barrier(j))break;
    }
  }
  // Some extracts preserve a role prefix but omit the heading and dates.
  // It can be matched only against a unique role period in this same capture.
  if(!results.length&&clean.join(" ").includes(q)){
    const prefix=excerpt.split(/[:|·]/)[0].trim();
    if(prefix.length<100&&prefix!==excerpt){
      const exact=own.filter(s=>norm(s.title)===norm(prefix));
      if(exact.length)results.push(...exact);
    }
  }
  return [...new Map(results.map(s=>[norm(s.title)+"|"+norm(s.org)+"|"+s.start+"|"+(s.end??"")+"|"+!!s.open,s])).values()];
}

export type Published = { date: string; quote: string };
const DAY_LINE = new RegExp("^(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day,?\\s+)?" + MONTH + "\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+" + YEAR + "$", "i");
const LABELLED = new RegExp("^(?:published|posted|updated|date)\\s*:?\\s*(?:" + MONTH + "\\.?\\s+(\\d{1,2}),?\\s+" + YEAR + "|" + YEAR + "-(\\d{2})-(\\d{2}))", "i");

/** The publication date a page states about itself, or a /YYYY/MM/ URL path.
 * It dates when something was said or published, not the events described. */
export function publishedDate(s: SourceDocument): Published | undefined {
  for (const raw of s.text.slice(0, 6000).split(/\r?\n/).slice(0, 80)) {
    const line = tidy(raw);
    let m = DAY_LINE.exec(line);
    if (m) {
      const d = m[3] + "-" + pad(month(m[1])) + "-" + pad(Number(m[2]));
      if (Number.isFinite(Date.parse(d)) && Number(m[3]) <= thisYear()) return { date: d, quote: line };
    }
    m = LABELLED.exec(line);
    if (m) {
      const d = m[3] ? m[3] + "-" + pad(month(m[1])) + "-" + pad(Number(m[2])) : m[4] + "-" + m[5] + "-" + m[6];
      if (Number.isFinite(Date.parse(d)) && Number(d.slice(0, 4)) <= thisYear()) return { date: d, quote: line };
    }
  }
  const url = withScheme(s.url);
  try {
    const p = url ? /\/((?:19|20)\d{2})\/(0[1-9]|1[0-2])(?:\/(0[1-9]|[12]\d|3[01]))?\//.exec(new URL(url).pathname + "/") : null;
    if (p && Number(p[1]) <= thisYear()) return { date: p[1] + "-" + p[2] + (p[3] ? "-" + p[3] : ""), quote: "Page address: " + new URL(url!).pathname };
  } catch {
    /* invalid URL */
  }
  return undefined;
}

export function dayLabel(d: string) {
  const [y, m, day] = d.split("-");
  return (m ? NAMES[Number(m)] + " " : "") + (day ? Number(day) + ", " : "") + y;
}

/** Third-party page furniture that is not about anyone: menus, subscribe and
 * contact prompts, legal footers and publisher self-descriptions. */
export function isPageBoilerplate(text: string): boolean {
  const t = text.trim();
  if (!t) return true;
  const slashes = t.split(/\s\/\s/);
  if (slashes.length >= 3 && slashes.every((part) => part.trim().split(/\s+/).length <= 4)) return true;
  return (
    t.length < 360 &&
    !/\b(?:I|we|my|our)\b/.test(t) &&
    /\b(?:contact us|subscribe (?:today|now)|subscribe to (?:our|the)|newsletter|submit feedback|press releases|all rights reserved|privacy policy|terms (?:&|and) (?:privacy|conditions)|cookie policy|enable javascript|do not sell my info|see less see more|find contact details|others named|is part of the [\w\s]{1,40} network|is a daily publication|to be included in our (?:video )?interviews)\b/i.test(t)
  );
}

/** A passage that sits under a publisher's own section ("About Augusta CEO",
 * "Get the Daily … Briefing") describes the site, not the person. */
export function inPublisherSection(sourceText: string, excerpt: string, subjectName: string): boolean {
  const at = sourceText.indexOf(excerpt.slice(0, 80));
  if (at < 0) return false;
  const before = sourceText.slice(0, at).split(/\r?\n/).reverse();
  const head = before.find((l) => /^#{2,4}\s/.test(l.trim()));
  if (!head) return false;
  const h = head.replace(/^#+\s*/, "").trim();
  const last = subjectName.trim().split(/\s+/).pop() ?? "";
  if (last.length > 1 && h.toLowerCase().includes(last.toLowerCase())) return false;
  return /^(?:about\s+\S|get the\b|subscribe|newsletter|contact|related|more from|follow us|share this|sponsored|advertis|looking for a different|others named|top .+ employees|search\b)/i.test(h);
}

/** A run of navigation words ("About Direct Connect Newsletter Contact Sponsor
 * News Features Video") or a listing table dump. */
export function isNavigationRun(text: string): boolean {
  const words = text.match(/\b(?:About|Contact|Newsletter|Sponsor|News|Features|Video|Home|Subscribe|Login|Log in|Sign in|Sign up|Search|Blog|Careers|Pricing|Privacy|Terms|Help|Menu|Insiders|Indices|Watchlist|Rankings|Stock Market|Connections|Direct Connect)\b/g) ?? [];
  return new Set(words).size >= 4 || /\b(?:all active positions of|see the detail of|see company connections|see the personal network|view similar profiles)\b/i.test(text);
}

/** A comma list of five or more short items with no verb is a skills field, not an event. */
export function isSkillList(text: string): boolean {
  const items = text.replace(/\.$/, "").split(/\s*[,;|•]\s*/);
  return items.length >= 5 && items.every((i) => i.length > 1 && i.split(/\s+/).length <= 4) && !/\b(?:led|built|joined|founded|started|decided|managed|grew|launched)\b/i.test(text);
}

