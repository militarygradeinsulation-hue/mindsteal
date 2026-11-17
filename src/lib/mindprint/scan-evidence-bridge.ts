/**
 * Bridge the source-verified research graph and the actual Scan form inputs.
 * The graph used to render quoted facts even when AI source selection omitted
 * the corresponding page, leaving "0 text sources ready" and a disabled Save.
 *
 * Full retrieved pages are preferred. If the server only returned the
 * already-verified graph observations, keep their exact quoted excerpts with
 * the original publisher URL. Never promote search snippets or unattributed
 * summaries into behavioral evidence.
 */
import type { AutofillSource } from "./autofill.functions";
import type { ResearchGraphResult } from "./scrapegraph-evidence";
import type { SourceType } from "./types";
import { publicResearchUrl } from "./research-attribution";
import { samePublicUrl } from "./source-candidate-review";

export type ReadyPublicSource = {
  type: SourceType; name: string; url: string; text: string; auto: true;
};

const searchPreview = (source: AutofillSource) =>
  source.evidenceClass === "search_excerpt" ||
  /^Search result corroboration:/i.test(source.title.trim());

export function isUsableScanExpansion(
  source: { name: string; text: string; auto?: boolean },
): boolean {
  // Older sessions could retain these automatic preview records. They still
  // must not make the analysis button clickable or enter the evidence model.
  return Boolean(source.text.trim()) &&
    !/^Search result corroboration:/i.test(source.name.trim());
}

function publicHttps(input: string): string | null {
  const url = publicResearchUrl(input);
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" ||
      [...parsed.searchParams.keys()].some(key => /^(?:token|auth|key|secret|session|signature|code|access_token)$/i.test(key)))
      return null;
    return url;
  } catch { return null; }
}

function sourceTypeFromUrl(url: string): SourceType {
  try {
    const host = new URL(url).hostname;
    if (/(?:^|\.)podcasts\.apple\.com$|(?:^|\.)open\.spotify\.com$/.test(host)) return "podcast_transcript";
  } catch { /* already validated */ }
  return "article";
}

export function readyAutofillSources(
  sources: readonly AutofillSource[],
  graph?: ResearchGraphResult,
): ReadyPublicSource[] {
  const result: ReadyPublicSource[] = [];
  for (const source of sources) {
    // LinkedIn profile text is handled separately through profileDraft.
    if (source.kind === "linkedin" || searchPreview(source)) continue;
    const url = publicHttps(source.url);
    const text = source.excerpts.filter(x => x.trim()).join("\n\n").trim();
    if (!url || text.length < 30) continue;
    result.push({ type: source.kind as SourceType, name: source.title.slice(0, 180),
      url, text, auto: true });
  }
  // A verified graph fact was checked verbatim against a retrieved page and
  // already passed the identity gate server-side. Preserve a *quoted excerpt*
  // when the corresponding full-page record failed to reach the UI. Do not
  // mislabel these excerpts as full articles.
  if ((graph?.pages ?? 0) < 1) return result;
  const grouped: ReadyPublicSource[] = [];
  for (const fact of graph?.facts ?? []) {
    if (fact.basis !== "source_quote") continue;
    const url = publicHttps(fact.sourceUrl);
    const quote = fact.quote.replace(/\s+/g, " ").trim();
    if (!url || quote.length < 30 || quote.length > 600 ||
        /^!?\[.*\]\(https?:\/\//.test(quote) ||
        /^https?:\/\/\S+$/.test(quote) ||
        quote.split(/\s+/).length < 6) continue;
    // Don't append selected graph quotes to a full source's already captured
    // text. The full page is better provenance and contains those passages.
    if (result.some(source => samePublicUrl(source.url, url))) continue;
    const existing = grouped.find(source => samePublicUrl(source.url, url));
    if (existing) {
      if (!existing.text.includes(quote)) existing.text += "\n\n" + quote;
    } else {
      grouped.push({ type: sourceTypeFromUrl(url),
        name: ("Verified quoted excerpts: " + (fact.sourceTitle || new URL(url).hostname)).slice(0, 180),
        url, text: quote, auto: true });
    }
  }
  return [...result, ...grouped];
}
