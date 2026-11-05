import { sourceTextForExtraction } from "./linkedin-profile-evidence";

/** All accepted documents participate in the single dossier synthesis request.
 * The previous caller passed only the first 22 of up to 35 admitted pages,
 * silently preventing late publisher families from contributing any facts.
 * Keep URLs and source indexes stable so citations can be checked verbatim
 * against the full, separately saved source text.
 */
export type SynthesisInputDoc = { url: string; title: string; text: string; attribution?: string };
export const MAX_DOSSIER_RESEARCH_DOCS = 35;
const MAX_GENERAL_TEXT = 5200;
const MAX_EXACT_PROFILE_TEXT = 24000;

export function balancedDossierSourceText(text: string, attribution?: string): string {
  const value = sourceTextForExtraction(text, attribution);
  const limit = attribution === "exact_linkedin" ? MAX_EXACT_PROFILE_TEXT : MAX_GENERAL_TEXT;
  // Never trim the verified profile below its original 24k capture; factual
  // education and career sections may occur in the middle of that record.
  if (value.length <= limit) return value;
  // Keep both the opening professional context and the end of long pages,
  // where education, work history and source credits frequently appear.
  const head = Math.ceil(limit * 0.56), tail = limit - head;
  return value.slice(0, head) + "\n\n[Additional middle paragraphs retained in the saved source]\n" +
    value.slice(-tail);
}

export function buildBalancedDossierCorpus(docs: SynthesisInputDoc[]): string {
  return docs.slice(0, MAX_DOSSIER_RESEARCH_DOCS)
    .map((d, i) => [
      "### SOURCE " + i,
      "URL: " + d.url,
      "TITLE: " + d.title,
      "ATTRIBUTION: " + (d.attribution || "unverified"),
      balancedDossierSourceText(d.text, d.attribution),
    ].join("\n")).join("\n\n");
}
