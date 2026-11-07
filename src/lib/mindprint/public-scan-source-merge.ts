import type { AutofillResult } from "./autofill.functions";

/**
 * Search results must never be silently combined with a different namesake.
 * Exact LinkedIn URL attribution is checked separately before this helper.
 */
export function namesCompatibleForPublicScan(supplied: string, retrieved: string): boolean {
  if (!supplied.trim() || !retrieved.trim()) return true;
  const tokens = (name: string) => name.toLowerCase().replace(/[^a-z\s-]/g, " ")
    .split(/[\s-]+/).filter(part => part.length > 0 && !["mr", "mrs", "ms", "dr", "prof"].includes(part));
  const expected = tokens(supplied), actual = tokens(retrieved);
  if (expected.length < 2 || actual.length < 2) return false;
  if (expected[expected.length - 1] !== actual[actual.length - 1]) return false;
  const first = expected[0], other = actual[0];
  if (first === other || (first.length === 1 && first === other[0]) ||
      (other.length === 1 && other === first[0])) return true;
  // Only explicitly known short-name variants, never an arbitrary shared
  // initial (Jane and John Example must not be treated as one person).
  const variants: Record<string, string> = {
    joe: "joseph", bob: "robert", bill: "william", mike: "michael",
    jim: "james", liz: "elizabeth", kate: "katherine", tom: "thomas",
  };
  return variants[first] === other || variants[other] === first;
}

/**
 * Combine verified public research with explicitly authorized professional
 * writing, keeping two distinct source records and source provenance.
 */
export function mergePublicScanWriting(researched: AutofillResult, provided: AutofillResult): AutofillResult {
  const usable = (text: string) => text && !/^(?:not established|profile identity not verified|contact name not established)$/i.test(text.trim());
  return {
    ...researched,
    name: usable(researched.name) ? researched.name : provided.name,
    role: usable(researched.role) ? researched.role : provided.role,
    company: usable(researched.company) ? researched.company : provided.company,
    headline: usable(researched.headline) ? researched.headline : provided.headline,
    // The public About field must remain verbatim when obtained from a public
    // source. User-pasted text is carried as an explicitly labeled source.
    about: researched.about,
    sources: [...researched.sources, ...provided.sources],
  };
}
