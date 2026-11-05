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
  if (analysis === "credits_exhausted") {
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
  const hasProfile = result.sources.some(source =>
    source.kind === "linkedin" && source.excerpts.some(text => text.trim().length >= 120));
  if (!hasProfile && summary.failures.profile_enrichment_disabled) {
    notices.push("LinkedIn profile enrichment is disabled on a scanning connection. Other attributable public sources remain usable.");
  } else if (!hasProfile && summary.failures.profile_not_found) {
    notices.push("The scanning service did not have a matching LinkedIn profile record. Other attributable public sources remain usable.");
  }
  const managedQuotaFailure = summary.diagnostics.some(item =>
    item.route === "lovable_managed" && item.reason === "quota_exhausted");
  if (managedQuotaFailure) {
    notices.push(options.includeProvider
      ? "Lovable's scanning allowance was exhausted. Any source text already retrieved has been retained."
      : "The scanning allowance was exhausted. Any source text already retrieved has been retained.");
  } else if (!result.sources.length && summary.failures.rate_limited) {
    notices.push("Scanning is temporarily rate-limited. Try again later or add professional source text.");
  }
  const searchFailure = summary.diagnostics.find(item => item.provider === "perplexity" && item.outcome === "failure");
  if (searchFailure && !managedQuotaFailure) {
    notices.push(searchFailure.reason === "authentication"
      ? "Perplexity search authorization failed. Check that the managed connection is linked to this project."
      : searchFailure.reason === "rate_limited"
      ? "Perplexity search hit its request limit. Full web research is temporarily unavailable."
      : searchFailure.reason === "invalid_response"
      ? "Perplexity returned an unrecognized search response. Source discovery could not complete."
      : "Perplexity web search was unavailable or timed out. No verified source pages were fabricated.");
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
