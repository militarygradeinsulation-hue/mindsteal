import type { AutofillResult } from "./autofill.functions";

/** Explain retrieval gaps without exposing credentials or provider error bodies. */
export function researchProviderNotices(
  result: Pick<AutofillResult, "sources" | "researchStats">,
  options: { includeProvider?: boolean } = {},
): string[] {
  const summary = result.researchStats?.providerSummary;
  if (!summary) return [];
  const notices: string[] = [];
  const analysis = result.researchStats?.analysisStatus;
  if (analysis === "source_only") {
    notices.push("The first research pass returned verified public sources without waiting for deep AI analysis. You can analyze and save now, or use Expand Research for a deeper report.");
  } else if (analysis === "credits_exhausted") {
    notices.push("AI report-generation credits appear exhausted. Public sources were retained, but full AI analysis did not run.");
  } else if (analysis === "rate_limited") {
    notices.push("AI report generation was rate-limited. This is a short fallback, not the full intelligence analysis.");
  } else if (analysis === "not_configured") {
    notices.push("The AI analysis connection is not configured. Only sourced facts can be shown.");
  } else if (analysis === "failed") {
    notices.push("Deep AI analysis failed. The scanner returned a short source-backed fallback rather than inventing findings.");
  } else if (analysis === "no_full_pages") {
    notices.push("No full source pages were available for deep analysis. Search previews alone cannot produce the detailed Mindprint report.");
  }
  // LinkedIn is an identity/search seed; a refused direct profile read is
  // expected and never shown as a problem.
  const searchFailure = summary.diagnostics.find(item => item.provider === "perplexity" && item.outcome === "failure");
  const fallbackRecovered = summary.diagnostics.some(item =>
    item.provider === "firecrawl" && item.operation === "search" && item.outcome === "success");
  const managedQuotaFailure = summary.diagnostics.some(item =>
    item.route === "lovable_managed" && item.reason === "quota_exhausted");
  if (searchFailure && fallbackRecovered) {
    notices.push("Perplexity search was unavailable or rate-limited. Firecrawl Search discovered backup source links; Jina, Firecrawl and Scrape.do can then read those public pages.");
  } else if (searchFailure) {
    notices.push(searchFailure.reason === "authentication"
      ? "Perplexity search authorization failed, and no Firecrawl search fallback succeeded."
      : searchFailure.reason === "rate_limited"
      ? "Perplexity search hit its request limit, and Firecrawl search did not recover source discovery."
      : searchFailure.reason === "invalid_response"
      ? "Perplexity returned an unrecognized response, and no Firecrawl fallback succeeded."
      : "Perplexity web search was unavailable or timed out; no Firecrawl search fallback succeeded.");
  } else if (managedQuotaFailure) {
    notices.push(options.includeProvider
      ? "Lovable's scanning allowance was exhausted. Any source text already retrieved has been retained."
      : "The scanning allowance was exhausted. Any source text already retrieved has been retained.");
  } else if (!result.sources.length && summary.failures.rate_limited) {
    notices.push("Scanning is temporarily rate-limited. Try again later or add professional source text.");
  }
  // Count pages that stayed unreadable after every reader (free reader,
  // Firecrawl, Scrape.do), not each first-tier miss that a later tier fixed.
  const failedReads = result.researchStats?.inaccessible ?? 0;
  if (failedReads > 0) {
    notices.push(failedReads + " public source page(s) could not be fully read. Search snippets alone cannot support a detailed behavioral report.");
  }
  if (summary.diagnostics.some(item => item.provider === "perplexity") && !result.sources.length && !searchFailure) {
    notices.push("Search may have returned links, but no identity-verified full source text was attached. This is an evidence-limited scan, not a complete intelligence report.");
  }
  if ((result.researchStats?.searchExcerpts ?? 0) > 0) {
    notices.push("Some blocked pages were retained as attributable search excerpts. They support factual identity and professional background only, not behavioral or personality claims.");
  }
  if (options.includeProvider && summary.diagnostics.some(item =>
    item.route === "lovable_managed" && item.outcome === "success")) {
    notices.push("Lovable's scanning connection was used for this research.");
  }
  return notices;
}
