import type { Mindprint, SourceType } from "./types";
import { isResearchSearchPreview } from "./research-source-provenance";

/** The report's source universe includes saved text, cited research pages,
 * and profile/platform pointers. Those are DIFFERENT evidence strengths.
 * Never count a discovered URL or social handle as a retrieved text source.
 */
export const PROFESSIONAL_FOOTPRINT_CHANNELS = [
  "LinkedIn profile", "Professional posts", "Company & training",
  "Podcasts & interviews", "Video & talks", "News & articles",
  "Education & alumni", "Books & publications", "Social platforms",
  "Developer & technical", "Newsletters & blogs", "Other professional web",
] as const;
export type FootprintChannel = typeof PROFESSIONAL_FOOTPRINT_CHANNELS[number];
export type FootprintRecord = {
  url: string;
  title: string;
  channel: FootprintChannel;
  state: "saved_text" | "cited_page" | "profile_link";
  provenance?: "observed" | "user_provided" | "inferred";
  textCharacters: number;
  evidenceCount: number;
};
const normalized = (value: string): string => {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    if (url.username || url.password) return "";
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    return "https://" + host + url.pathname.replace(/\/+$/, "") + url.search;
  } catch { return ""; }
};
export function professionalFootprintChannel(
  urlValue: string, title: string, sourceType?: SourceType,
): FootprintChannel {
  const url = normalized(urlValue).toLowerCase(), label = title.toLowerCase();
  // Provider and exact URL identities outrank generic titles such as "Research
  // about Jane"; the old title regex classified those as book publications.
  if (/linkedin\.com\/in\//.test(url) || ["linkedin_manual", "linkedin_connector", "profile_export"].includes(sourceType || ""))
    return "LinkedIn profile";
  if (sourceType === "linkedin_post" || sourceType === "x_post" ||
    /linkedin\.com\/posts\/|linkedin\.com\/feed\/update\/|\bx\.com\/[^/]+\/status\//.test(url))
    return "Professional posts";
  if (sourceType === "podcast_transcript" ||
    /podcast|spotify\.com|podchaser\.com|mixergy\.com|podcasts\.apple\.com|\/episode\//.test(url + " " + label))
    return "Podcasts & interviews";
  if (sourceType === "video_transcript" ||
    /youtube\.com|youtu\.be|vimeo\.com|webinar|keynote|conference|speaker|talks?\b|panel\b/.test(url + " " + label))
    return "Video & talks";
  if (/\/alumni\/|\/education\/|\.edu\/|(?:university|college|alumni|commencement|academy|school)\b/.test(url + " " + label))
    return "Education & alumni";
  if (/github\.com|gitlab\.com|stackoverflow\.com/.test(url)) return "Developer & technical";
  if (/substack\.com|medium\.com|newsletter|\/blog\//.test(url + " " + label))
    return "Newsletters & blogs";
  if (/instagram\.com|tiktok\.com|facebook\.com|twitter\.com|x\.com/.test(url))
    return "Social platforms";
  if (/\/(?:books?|publications?|whitepapers?|papers?)\/|(?:^|\W)(?:book|books|publication|publications|author biography|journal paper|whitepaper)(?:\W|$)/.test(url + " " + label))
    return "Books & publications";
  if (sourceType === "article" ||
    /\b(news|press|article|story|interview|media|feature)\b|\/news\/|\/press\/|\/articles?\//.test(url + " " + label))
    return "News & articles";
  if (sourceType === "company_bio" ||
    /\b(company|acquisition|business|training|course|workshop|product|shop|store|team|leadership|venture)\b|\/training\/|\/company\/|\/team\//.test(url + " " + label))
    return "Company & training";
  return "Other professional web";
}

export function mindprintResearchFootprint(mp: Mindprint): {
  records: FootprintRecord[];
  savedTexts: number;
  citedPages: number;
  profileLinks: number;
  substantive: number;
  observedSources: number;
  independentDomains: number;
  channels: { name: FootprintChannel; count: number; savedTexts: number }[];
} {
  const records = new Map<string, FootprintRecord>();
  const subjectUrl = normalized(mp.subject.linkedinUrl || "");
  if (subjectUrl) records.set(subjectUrl, {
    url: subjectUrl, title: "Canonical LinkedIn reference", channel: "LinkedIn profile",
    state: "profile_link", textCharacters: 0, evidenceCount: 0,
  });
  for (const link of mp.dossier?.links || []) {
    const url = normalized(link.url);
    if (!url || records.has(url)) continue;
    records.set(url, { url, title: link.platform || "Professional link",
      channel: professionalFootprintChannel(url,link.platform),
      state: "profile_link", textCharacters: 0, evidenceCount: 0 });
  }
  for (const cited of mp.dossier?.sources || []) {
    const url = normalized(cited.url);
    if (!url || records.get(url)?.state === "saved_text") continue;
    records.set(url, { url, title: cited.title || url,
      channel: professionalFootprintChannel(url,cited.title || ""),
      state: "cited_page", textCharacters: 0, evidenceCount: 0 });
  }
  // Pages mentioned in validated research quotes and supported dossier
  // history must appear in the source register even if their full body was
  // not retained in this particular report. Count them as cited references,
  // not captured texts or independently retrieved publisher pages.
  for (const fact of mp.researchGraph?.facts ?? []) {
    if (fact.basis !== "source_quote" || !fact.quote.trim()) continue;
    const url = normalized(fact.sourceUrl);
    if (!url || records.has(url)) continue;
    records.set(url, { url, title: fact.sourceTitle || url,
      channel: professionalFootprintChannel(url, fact.sourceTitle || ""),
      state: "cited_page", textCharacters: 0, evidenceCount: 0 });
  }
  for (const row of [...(mp.dossier?.career ?? []), ...(mp.dossier?.education ?? []),
    ...(mp.dossier?.businesses ?? [])]) {
    const url = normalized(row.sourceUrl);
    if (!url || records.has(url)) continue;
    records.set(url, { url, title: new URL(url).hostname,
      channel: professionalFootprintChannel(url, ""), state: "cited_page",
      textCharacters: 0, evidenceCount: 0 });
  }
  const count = new Map<string, number>();
  for (const evidence of mp.evidence) count.set(evidence.sourceId, (count.get(evidence.sourceId) || 0) + 1);
  // Preserve unique source records even if the same canonical URL was supplied
  // manually and independently retrieved. The composite key reflects origin.
  for (const source of mp.sources) {
    // Search descriptions were never retrieved publisher pages. A historical
    // preview can remain in the vault for identity review without inflating
    // the displayed "captured" total or occupying a false publication lane.
    if (source.observationType === "inferred" || isResearchSearchPreview(source) || !source.text?.trim()) continue;
    const url = normalized(source.url || "");
    if (!url) continue;
    const key = url + "|" + source.observationType + "|" + source.type;
    records.set(key, {
      url, title: source.name, channel: professionalFootprintChannel(url, source.name, source.type),
      state: "saved_text", provenance: source.observationType,
      textCharacters: source.text?.length || 0,
      evidenceCount: count.get(source.id) || 0,
    });
    // A source body supersedes the same cited URL, but we keep separate manual
    // and observed bodies when both are present.
    const pointer = records.get(url);
    if (pointer?.state !== "saved_text") records.delete(url);
  }
  const output = [...records.values()].sort((a,b) =>
    ["saved_text","cited_page","profile_link"].indexOf(a.state) -
    ["saved_text","cited_page","profile_link"].indexOf(b.state));
  const saved = output.filter(x=>x.state==="saved_text");
  const domains = new Set(saved.filter(x=>x.provenance==="observed" && x.textCharacters >= 170)
    .map(x=>new URL(x.url).hostname.replace(/^www\./,"")));
  return {
    records: output,
    savedTexts: saved.length,
    citedPages: output.filter(x=>x.state==="cited_page").length,
    profileLinks: output.filter(x=>x.state==="profile_link").length,
    substantive: saved.filter(x=>x.textCharacters >= 170).length,
    observedSources: saved.filter(x=>x.provenance==="observed").length,
    independentDomains: domains.size,
    channels: PROFESSIONAL_FOOTPRINT_CHANNELS.map(name=>({
      name,
      count: output.filter(x=>x.channel===name).length,
      savedTexts: saved.filter(x=>x.channel===name).length,
    })),
  };
}
