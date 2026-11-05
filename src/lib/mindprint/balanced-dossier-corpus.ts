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
  // Reserve some of the input budget for the middle of long interviews or
  // biographies. Chronology, schools and prior companies often appear beyond
  // the introduction but before the footer. The entire page remains saved.
  const head = Math.round(limit * 0.48), tail = Math.round(limit * 0.20);
  const middleBudget = limit - head - tail;
  const middle = value.slice(head, -tail);
  const lines = middle.split(/\n+/).map(line => line.trim()).filter(Boolean);
  const signal = /\b(university|college|degree|education|school|career|experience|previous|formerly|founder|co-founder|ceo|director|employer|acquired|partnership|publication|author|podcast|interview|book|launched|customer|revenue|decision|workshop|mentor)\b/i;
  const chosen: string[] = [];
  let used = 0;
  for (const line of lines) {
    if (!signal.test(line)) continue;
    const snippet = line.slice(0, 420);
    if (used + snippet.length + 1 > middleBudget) break;
    chosen.push(snippet); used += snippet.length + 1;
  }
  // Do not fabricate content or imply the middle was fully analyzed.
  return value.slice(0, head) + "\n\n[Relevant passages from the middle of the same saved source]\n" +
    (chosen.length ? chosen.join("\n") : middle.slice(0, middleBudget)) +
    "\n\n[Closing passage of same source]\n" + value.slice(-tail);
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
