import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const publicExample = readFileSync(new URL("../../routes/examples.$slug.tsx", import.meta.url), "utf8");
const shareReport = readFileSync(new URL("../../routes/shared-intel.$token.tsx", import.meta.url), "utf8");

describe("Back to Business Leaks navigation on Mindprint reports", () => {
  it("uses a fixed business homepage, not arbitrary visitor input or an open redirect", () => {
    expect(publicExample).toContain('const BUSINESS_LEAKS_HOME = "https://every-business-leaks.lovable.app/"');
    expect(publicExample).toContain("href={BUSINESS_LEAKS_HOME}");
    expect(publicExample).toContain("Back to Business Leaks Home");
    expect(publicExample).toContain('aria-label="Back to Business Leaks website home"');
  });

  it("is available on the loaded public example and on unavailable example screens", () => {
    const occurrences = publicExample.split("href={BUSINESS_LEAKS_HOME}").length - 1;
    expect(occurrences).toBeGreaterThanOrEqual(3);
    expect(publicExample).toContain('<Link to="/"');
    expect(publicExample).toContain('onClick={() => void loadLiveResearch()}');
  });

  it("also provides the return link for the four historical, approved shared reports", () => {
    expect(shareReport).toContain("permanentHomepageExampleSlug(token)");
    expect(shareReport).toContain("href={businessLeaksHome}");
    expect(shareReport).toContain("Back to Business Leaks Home");
    // An unavailable shared report must never be replaced by a public example snippet.
    expect(shareReport).not.toContain("if (original) return original");
  });
});
