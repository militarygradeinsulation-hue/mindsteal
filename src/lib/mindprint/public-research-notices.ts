import type { AutofillResult } from "./autofill.functions";

/** Explain retrieval gaps without exposing credentials or provider error bodies. */
export function researchProviderNotices(
  result: Pick<AutofillResult, "sources" | "researchStats">,
  options: { includeProvider?: boolean } = {},
): string[] {
  const summary = result.researchStats?.providerSummary;
  if (!summary) return [];
  const notices: string[] = [];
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
  if ((result.researchStats?.searchExcerpts ?? 0) > 0) {
    notices.push("Some blocked pages were retained as attributable search excerpts. They support factual identity and professional background only, not behavioral or personality claims.");
  }
  if (options.includeProvider && summary.diagnostics.some(item =>
    item.route === "lovable_managed" && item.outcome === "success")) {
    notices.push("Lovable's scanning connection was used for this research.");
  }
  return notices;
}
