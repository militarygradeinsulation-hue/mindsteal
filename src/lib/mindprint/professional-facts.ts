import type { Dossier } from "./dossier";
import { publicResearchUrl } from "./research-attribution";
import { linkedInProfileSlug } from "./public-source-discovery";

export type ProfessionalFactDocument = { url: string; title?: string; text: string };
export type ProfessionalFacts = Pick<Dossier, "education" | "career" | "businesses">;
type Section = "education" | "experience" | "businesses" | null;
const month = "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)";
const dates = new RegExp("\\b(?:" + month + "\\s+)?(?:19|20)\\d{2}(?:\\s*(?:[-–—]|to)\\s*(?:(?:" + month + "\\s+)?(?:19|20)\\d{2}|Present|Current|Now))?\\b", "i");
const degree = /\b(?:bachelor|master|doctor|ph\.?d|mba|b\.?sc|m\.?sc|b\.?a\.?|m\.?a\.?|b\.?s\.?|m\.?s\.?|degree|diploma|certificate|associate of)\b/i;
const role = /\b(?:founder|owner|chief|ceo|cto|cfo|coo|director|manager|engineer|developer|analyst|officer|president|consultant|advis[oe]r|partner|specialist|lead|designer|professor|researcher|teacher|intern|associate|board member|operator|coordinator|supervisor|architect|principal|assistant|administrator|technician|representative|receptionist|accountant|scheduler|clerk)\b/i;
const affiliation = /\b(?:founder|owner|board member|board chair|advis[oe]r|partner)\b/i;
const key = (value: string) => value.toLowerCase().replace(/\s+/g, " ").trim();
function clean(raw: string): string {
  return raw.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^\s*(?:#{1,6}\s+|[-*•]\s+|\d+[.)]\s+)/, "").replace(/\*\*|__/g, "").trim();
}
function sectionOf(value: string): Section {
  const heading = value.replace(/:$/, "").trim();
  if (/^(?:education|academic background|educational background)$/i.test(heading)) return "education";
  if (/^(?:experience|work experience|professional experience|employment history|career)$/i.test(heading)) return "experience";
  if (/^(?:businesses(?:\s*(?:&|and)\s*affiliations)?|affiliations|ventures)$/i.test(heading)) return "businesses";
  return null;
}
const otherSection = /^(?:about|summary|contact(?: info)?|skills|licenses(?:\s*(?:&|and)\s*certifications)?|certifications|publications|interests|recommendations|languages|honors(?:\s*(?:&|and)\s*awards)?|activity|volunteering|projects|people also viewed|similar profiles)$/i;
const companyName = (value: string) => value.replace(/\s*[·|]\s*(?:full[- ]time|part[- ]time|self[- ]employed|contract|freelance|internship).*$/i, "").trim();
function dateLine(value: string): string {
  const field = value.split(/\s+[·|]\s+/)[0].trim();
  const found = dates.exec(field);
  return found?.index === 0 && !field.slice(found[0].length).replace(/\.$/, "").trim() ? found[0] : "";
}
function companyLink(raw: string): string {
  const match = /\[[^\]]+\]\((https?:\/\/(?:www\.)?linkedin\.com\/company\/[^\s)]+)\)/i.exec(raw);
  return match ? publicResearchUrl(match[1]) || "" : "";
}
function unique<T>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter(item => { const id = key(JSON.stringify(item)); if (seen.has(id)) return false; seen.add(id); return true; });
}

/** Callers must supply sources already attributed to the subject. This reads
 * literal section entries only; it does not infer a biography from prose,
 * search snippets, a profile headline, an employer name, or a URL slug. */
export function recoverProfessionalFacts(docs: ProfessionalFactDocument[]): ProfessionalFacts {
  return parseSections(docs,false);
}

/** Pasted work histories have no URL. Keep these entries local to the draft.
 * The regular public evidence pipeline still requires a valid public URL. */
export function resumeSections(text:string):ProfessionalFacts {
  return parseSections([{text,url:""}],true);
}
function parseSections(docs: ProfessionalFactDocument[],local:boolean):ProfessionalFacts {
  const facts: ProfessionalFacts = { education: [], career: [], businesses: [] };
  for (const doc of docs) {
    const sourceUrl = local ? "" : publicResearchUrl(doc.url) || "";
    if ((!local && !sourceUrl) || typeof doc.text !== "string") continue;
    const lines = doc.text.replace(/\r\n?/g, "\n").split("\n").map(raw => ({ raw, value: clean(raw), level: /^\s*(#{1,6})\s/.exec(raw)?.[1].length || 0 }));
    let section: Section = null, sectionLevel = 0;
    let school: Dossier["education"][number] | null = null;
    let job = { organization: "", title: "", years: "", sourceUrl };
    let business = { name: "", relationship: "", description: "", url: "", sourceUrl };
    let groupCompany = "", groupUrl = "", groupLevel = 0, jobUrl = "";
    const saveSchool = () => { if (school?.school) facts.education.push(school); school = null; };
    const saveJob = () => {
      if (job.organization && job.title) {
        facts.career.push(job);
        if (affiliation.test(job.title)) facts.businesses.push({ name: job.organization, relationship: job.title, description: "", url: jobUrl, sourceUrl });
      }
      job = { organization: "", title: "", years: "", sourceUrl }; jobUrl = "";
    };
    const saveBusiness = () => {
      if (business.name && business.relationship) facts.businesses.push(business);
      business = { name: "", relationship: "", description: "", url: "", sourceUrl };
    };
    const finish = () => { saveSchool(); saveJob(); saveBusiness(); groupCompany = ""; groupUrl = ""; groupLevel = 0; };
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]; let value = line.value;
      if (!value || /^(?:show (?:all|more)|see more|logo$|\d+ (?:yrs?|years?|mos?|months?)\b)/i.test(value)) continue;
      const inlineSection = /^(Education|Experience|Work experience|Professional experience|Businesses|Affiliations):\s*(.+)$/i.exec(value);
      const nextSection = sectionOf(inlineSection?.[1] ?? value);
      if (nextSection) {
        finish(); section = nextSection; sectionLevel = line.level;
        if (!inlineSection) continue;
        value = inlineSection[2];
      } else if (otherSection.test(value) || (section && sectionLevel && line.level && line.level <= sectionLevel)) {
        finish(); section = null; continue;
      }
      if (!section) continue;
      const label = /^([A-Za-z][A-Za-z /&-]{1,30}):\s*(.+)$/.exec(value);
      const labelKey = label?.[1].toLowerCase() ?? "";
      const labelValue = label?.[2].trim() ?? "";
      const years = dates.exec(value)?.[0] ?? "";
      if (section === "education") {
        const explicitSchool = ["school", "institution", "university", "college"].includes(labelKey);
        const schoolLink = /linkedin\.com\/school\//i.test(line.raw);
        const parts = (explicitSchool ? labelValue : value).split(/\s*[|·,]\s*/);
        const detailStart = parts.findIndex(part => degree.test(part) || dates.test(part));
        const schoolName = (detailStart > 0 ? parts.slice(0, detailStart) : parts.slice(0, 1)).join(", ");
        const sentence = /^(?:I|we|he|she|they|my|our|his|her|their|this|students)\b/i.test(schoolName) || /[.!?](?:\s|$)/.test(schoolName);
        const schoolLine = !label && /\b(?:university|college|institute|academy|school|polytechnic)\b/i.test(schoolName) && value.length < 250 && !degree.test(schoolName) && !sentence;
        if (explicitSchool || schoolLink || schoolLine) {
          saveSchool();
          school = { school: detailStart > 0 ? schoolName : (explicitSchool ? labelValue : value),
            detail: detailStart > 0 ? parts.slice(detailStart).filter(part => !dates.test(part)).join(" · ") : "",
            years: detailStart > 0 ? years : "", sourceUrl };
        } else if (school) {
          if (["degree", "qualification", "program", "programme", "field of study", "field"].includes(labelKey) || degree.test(value)) {
            const detail = label ? labelValue : value;
            school.detail = school.detail ? school.detail + "; " + detail : detail;
          }
          const explicitDate = dateLine(label && ["years", "dates", "period"].includes(labelKey) ? labelValue : value);
          if (explicitDate) school.years = explicitDate;
        }
        continue;
      }
      if (section === "businesses") {
        if (["name", "company", "organization", "business"].includes(labelKey)) {
          saveBusiness(); business.name = labelValue;
        } else if (["relationship", "role", "position"].includes(labelKey)) business.relationship = labelValue;
        else if (labelKey === "description") business.description = labelValue;
        else if (["url", "website"].includes(labelKey)) business.url = publicResearchUrl(labelValue) || "";
        continue;
      }
      // Compiled public profile records may use an unlinked company heading
      // immediately followed by an explicit title field. Keep that literal pair
      // without guessing employers from other headings or descriptive prose.
      const nextLabeled = lines.slice(i + 1).find(item => item.value);
      if (line.level > sectionLevel && sectionLevel > 0 && !label &&
          nextLabeled && /^(?:role|title|position|job title):\s*\S/i.test(nextLabeled.value) &&
          value.length <= 160 && !dates.test(value)) {
        saveJob(); groupCompany = companyName(value); groupLevel = line.level;
        groupUrl = companyLink(line.raw);
        job.organization = groupCompany; jobUrl = groupUrl;
        continue;
      }
      // Explicit labelled provider-record fields do not depend on visual order.
      if (["company", "employer", "organization", "organisation"].includes(labelKey)) {
        if (job.organization && job.title && key(job.organization) !== key(companyName(labelValue))) saveJob();
        job.organization = companyName(labelValue); jobUrl = companyLink(line.raw); continue;
      }
      if (["role", "title", "position", "job title"].includes(labelKey)) {
        if (job.title && job.organization) saveJob();
        job.title = labelValue;
        if (!job.organization && groupCompany) { job.organization = groupCompany; jobUrl = groupUrl; }
        continue;
      }
      if (["dates", "years", "period", "duration"].includes(labelKey)) { const field = dateLine(labelValue); if (field) job.years = field; continue; }
      const linkedCompany = companyLink(line.raw);
      if (groupLevel && line.level && line.level <= groupLevel && !linkedCompany) {
        saveJob(); groupCompany = ""; groupUrl = ""; groupLevel = 0;
      }
      if (linkedCompany) {
        if (job.organization && job.title && key(job.organization) !== key(companyName(value))) saveJob();
        if (!job.title) { groupCompany = companyName(value); groupUrl = linkedCompany; groupLevel = line.level; }
        job.organization = companyName(value); jobUrl = linkedCompany; continue;
      }
      const atCompany = /^(.+?)\s+(?:at|@)\s+(.+)$/i.exec(value);
      const columns = value.split(/\s+[|·]\s+/);
      if (atCompany && role.test(atCompany[1])) {
        saveJob(); job.title = atCompany[1].trim();
        let organization = atCompany[2];
        const dateStart = years ? organization.indexOf(years) : -1;
        if (dateStart > 0 && /[,|·]\s*$/.test(organization.slice(0, dateStart))) {
          organization = organization.slice(0, dateStart).replace(/[,|·\s]+$/, ""); job.years = years;
        }
        job.organization = companyName(organization); continue;
      }
      if (columns.length >= 2 && role.test(columns[0]) && dates.test(columns.slice(2).join(" "))) {
        saveJob(); job.title = columns[0]; job.organization = companyName(columns[1]); job.years = years; continue;
      }
      const following = lines.slice(i + 1).filter(item => item.value).slice(0, 3);
      const next = following[0];
      const nextCompany = next?.value.replace(/^(?:company|employer|organization|organisation):\s*/i, "") ?? "";
      const roleHeading = role.test(value) && value.length <= 140 && !label && !years;
      const companyThenDate = next && !dates.test(next.value) && !role.test(next.value) && !sectionOf(next.value) && !otherSection.test(next.value) &&
        next.value.length < 160 && !/^(?:full[- ]time|part[- ]time|self[- ]employed|contract|freelance|internship|remote|on-site|hybrid)$/i.test(next.value) &&
        following.slice(1).some(item => dateLine(item.value));
      if (roleHeading && (line.level > sectionLevel || companyThenDate)) {
        if (job.title) saveJob();
        job.title = value;
        job.organization = companyThenDate ? companyName(nextCompany) : groupCompany;
        jobUrl = companyThenDate ? companyLink(next?.raw ?? "") : groupUrl;
      } else if (dateLine(value) && job.title && job.organization) job.years = dateLine(value);
    }
    finish();
  }
  return { education: unique(facts.education), career: unique(facts.career), businesses: unique(facts.businesses) };
}

/** A fact-only dossier contains no generated psychological interpretation. */
export function factualDossier(docs: ProfessionalFactDocument[], generatedAt = new Date().toISOString()): Dossier | null {
  const facts = recoverProfessionalFacts(docs);
  if (!facts.education.length && !facts.career.length && !facts.businesses.length) return null;
  const cited = new Set([...facts.education, ...facts.career, ...facts.businesses].map(item => item.sourceUrl));
  return {
    generatedAt, synthesisStatus: "facts_only", summary: "", location: "", ...facts,
    links: [...cited].filter(url => linkedInProfileSlug(url)).map(url => ({ platform: "LinkedIn", url, note: "Provided profile source" })), topics: [],
    psychology: { overview: "", motivators: [], workingStyle: [], decisionStyle: [], pressurePoints: [], howToEngage: [] },
    mbti: null, inferences: [], sources: docs.flatMap(doc => {
      const url = publicResearchUrl(doc.url);
      return url && cited.has(url) ? [{ url, title: doc.title || url, kind: "" }] : [];
    }), searchedPages: docs.length,
  };
}
