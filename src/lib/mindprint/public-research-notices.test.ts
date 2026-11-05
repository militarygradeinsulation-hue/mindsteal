import { describe, expect, it } from "vitest";
import type { AutofillResult } from "./autofill.functions";
import type { PublicResearchDiagnostic } from "./public-research-provider.server";
import { researchProviderNotices } from "./public-research-notices";
import { createPublicReport } from "./public-report";

function result(diagnostics: PublicResearchDiagnostic[], withProfile = false): AutofillResult {
  const failures: NonNullable<NonNullable<AutofillResult["researchStats"]>["providerSummary"]>["failures"] = {};
  for (const item of diagnostics) if (item.reason) failures[item.reason] = (failures[item.reason] ?? 0) + 1;
  return {
    ok: true, name: "Jane Example", role: "", company: "", headline: "", about: "",
    posts: [], photoUrl: null, searched: 1, dossier: null,
    sources: withProfile ? [{
      kind: "linkedin", url: "https://www.linkedin.com/in/jane-example",
      title: "Jane Example | LinkedIn",
      excerpts: ["Jane Example leads an operations team. She documents professional experience, education, and public work. ".repeat(3)],
    }] : [],
    researchStats: {
      discovered: 1, attributed: Number(withProfile), forReview: 0, analyzed: 0, queries: 1,
      providerSummary: {
        attempted: diagnostics.length,
        succeeded: diagnostics.filter(item => item.outcome === "success").length,
        routesUsed: [...new Set(diagnostics.map(item => item.route))],
        failures, diagnostics,
      },
    },
  };
}
const failure = (reason: PublicResearchDiagnostic["reason"], route: PublicResearchDiagnostic["route"] = "lovable_managed"): PublicResearchDiagnostic =>
  ({ provider: "firecrawl", route, operation: "scrape", outcome: "failure", status: 403, reason });
const managedSuccess: PublicResearchDiagnostic = {
  provider: "firecrawl", route: "lovable_managed", operation: "scrape", outcome: "success", status: 200,
};

describe("research availability notices", () => {
  it("never shows a LinkedIn-enrichment warning and creates no evidence from a refused profile read", () => {
    const data = result([failure("profile_enrichment_disabled")]);
    const report = createPublicReport("example", "https://www.linkedin.com/in/jane-example", data, "2026-11-04T21:00:00Z");
    expect(report.preview.nextStep).not.toMatch(/enrichment|LinkedIn restricts/i);
    expect(report.html).not.toContain("profile enrichment is disabled");
    expect(report.preview.nextStep).toContain("company or job title");
    expect(report.preview.sourceCount).toBe(0);
    expect(report.preview.unlockEligible).toBe(false);
    expect(report.preview.nextStep).not.toContain("FIRECRAWL_API_KEY");
  });

  it("does not report the profile missing when the managed fallback recovered it", () => {
    const data = result([failure("profile_enrichment_disabled", "personal"), managedSuccess], true);
    expect(researchProviderNotices(data)).toEqual([]);
    const privateNotices = researchProviderNotices(data, { includeProvider: true });
    expect(privateNotices).toEqual(["Lovable's scanning connection was used for this research."]);
  });

  it("distinguishes an exhausted managed allowance from a personal quota failure that recovered", () => {
    const recovered = result([failure("quota_exhausted", "personal"), managedSuccess], true);
    expect(researchProviderNotices(recovered)).toEqual([]);
    const exhausted = result([failure("quota_exhausted", "personal"), failure("quota_exhausted")], true);
    expect(researchProviderNotices(exhausted).join(" ")).toContain("source text already retrieved has been retained");
    expect(researchProviderNotices(exhausted).join(" ")).not.toContain("Lovable");
    expect(researchProviderNotices(exhausted, { includeProvider: true }).join(" ")).toContain("Lovable's scanning allowance was exhausted");
    expect(exhausted.sources).toHaveLength(1);
  });

  it("makes a short fallback distinguishable from a completed deep report", () => {
    const incomplete = result([{ provider: "public_reader", route: "lovable_managed", operation: "scrape", outcome: "failure", reason: "blocked" }]);
    incomplete.researchStats!.analysisStatus = "no_full_pages";
    incomplete.researchStats!.inaccessible = 1;
    const message = researchProviderNotices(incomplete).join(" ");
    expect(message).toContain("No full source pages");
    expect(message).toContain("could not be fully read");
    const ai = result([]);
    ai.researchStats!.analysisStatus = "credits_exhausted";
    expect(researchProviderNotices(ai).join(" ")).toContain("AI report-generation credits");
    ai.researchStats!.analysisStatus = "complete";
    expect(researchProviderNotices(ai)).toEqual([]);
  });

  it("reports recovered Perplexity discovery without suggesting all research was blocked", () => {
    const data = result([
      { provider: "perplexity", route: "lovable_managed", operation: "search", outcome: "failure", reason: "rate_limited", status: 429 },
      { provider: "firecrawl", route: "personal", operation: "search", outcome: "success", status: 200 },
    ], true);
    const notices = researchProviderNotices(data).join(" ");
    expect(notices).toContain("Firecrawl Search discovered backup source links");
    expect(notices).not.toContain("Full web research is temporarily unavailable");
  });

  it("reports a failed fallback when Perplexity is blocked and Firecrawl cannot search", () => {
    const data = result([
      { provider: "perplexity", route: "lovable_managed", operation: "search", outcome: "failure", reason: "rate_limited", status: 429 },
      { provider: "firecrawl", route: "personal", operation: "search", outcome: "failure", reason: "quota_exhausted", status: 402 },
    ]);
    expect(researchProviderNotices(data).join(" ")).toContain("Firecrawl search did not recover source discovery");
  });

  it("keeps historical and pasted-text results free of unsupported provider claims", () => {
    const data = result([]);
    delete data.researchStats;
    expect(researchProviderNotices(data, { includeProvider: true })).toEqual([]);
    expect(researchProviderNotices(result([failure("rate_limited")])).join(" ")).toContain("temporarily rate-limited");
  });
});
