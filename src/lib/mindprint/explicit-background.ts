import type { Dossier } from "./dossier";
import type { ResearchDocument } from "./research-attribution";

/**
 * Evidence-only fallback for when the AI gateway is unavailable.
 * Only explicit field-labelled statements in fetched, attributed page text
 * are extracted. A name in search results, navigation, or a footer does not
 * establish education or employment.
 */
export function explicitProfessionalBackground(docs: ResearchDocument[]): Pick<Dossier, "education" | "career"> {
  const education: Dossier["education"] = [];
  const career: Dossier["career"] = [];
  const seen = new Set<string>();
  for (const doc of docs) {
    if (!["exact_linkedin", "links_exact_linkedin", "name_and_company", "name_and_url"].includes(doc.attribution)) continue;
    const lines = doc.text.split(/\r?\n/).map(x => x.replace(/^\s*[-*#>]+\s*/, "").trim()).filter(Boolean);
    for (const line of lines) {
      // Only structured, explicit statements. No neighboring-line guesses.
      const school = /^(?:education|university|college|school|alma mater|studied at|graduated from)\s*[:–-]\s*(.{5,140})$/i.exec(line);
      const work = /^(?:experience|employment|worked at|currently at|career|position)\s*[:–-]\s*(.{5,180})$/i.exec(line);
      if (school) {
        const value = school[1].replace(/\s+/g, " ").trim();
        if (/^(?:none|unknown|not listed|n\/a)$/i.test(value)) continue;
        const key = "edu:" + value.toLowerCase();
        if (!seen.has(key)) { seen.add(key); education.push({ school: value, detail: "", years: "", sourceUrl: doc.url }); }
      }
      if (work) {
        const value = work[1].replace(/\s+/g, " ").trim();
        if (/^(?:none|unknown|not listed|n\/a)$/i.test(value)) continue;
        // Only fill company and role when the source explicitly states "role at organization".
        const structured = /^(.{2,85}?)\s+(?:at|@)\s+(.{2,90})$/i.exec(value);
        if (!structured) continue;
        const title = structured[1].trim(), organization = structured[2].trim();
        const key = "job:" + (title + "|" + organization).toLowerCase();
        if (!seen.has(key)) { seen.add(key); career.push({ organization, title, years: "", sourceUrl: doc.url }); }
      }
    }
  }
  return { education: education.slice(0, 20), career: career.slice(0, 25) };
}

export function evidenceOnlyDossier(docs: ResearchDocument[], linkedinUrl: string): Dossier {
  const background = explicitProfessionalBackground(docs);
  return {
    generatedAt: new Date().toISOString(),
    summary: "Research retrieved attributable professional source text, but detailed AI synthesis was unavailable. Background below includes only explicit, source-labelled statements.",
    location: "", ...background, businesses: [],
    links: linkedinUrl && /linkedin\.com\/in\//i.test(linkedinUrl) ? [{ platform: "LinkedIn", url: linkedinUrl, note: "Submitted profile reference" }] : [],
    topics: [], psychology: { overview: "", motivators: [], workingStyle: [], decisionStyle: [], pressurePoints: [], howToEngage: [] },
    mbti: null, sources: docs.map(d => ({ url: d.url, title: d.title, kind: d.attribution })),
    searchedPages: docs.length, inferences: [],
  };
}
