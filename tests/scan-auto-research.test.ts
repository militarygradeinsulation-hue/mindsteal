import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { linkedInAutoResearchUrl } from "../src/lib/mindprint/scan-auto-research";

describe("workspace LinkedIn URL auto-research", () => {
  it("recognizes pasted, complete profile URLs with or without www/https", () => {
    expect(linkedInAutoResearchUrl("https://www.linkedin.com/in/nidalhamida")).toBe("https://www.linkedin.com/in/nidalhamida");
    expect(linkedInAutoResearchUrl("linkedin.com/in/TheJosephToney/")).toBe("https://www.linkedin.com/in/thejosephtoney");
    expect(linkedInAutoResearchUrl("  https://linkedin.com/in/jane-smith?trk=share&utm_source=copy  ")).toBe("https://www.linkedin.com/in/jane-smith");
  });

  it("does not automatically search unrecognized sites, partial paths or pasted text", () => {
    for (const value of [
      "", "https://www.linkedin.com/in/", "linkedin.com/company/example",
      "https://linkedin.com/in/ab", "https://fake-linkedin.com/in/jane-smith",
      "https://www.linkedin.com.evil.example/in/jane-smith",
      "https://www.linkedin.com/in/jane-smith plus unrelated content",
      "https://www.linkedin.com/in/jane-smith/other", "Jane Smith",
    ]) {
      expect(linkedInAutoResearchUrl(value)).toBeNull();
    }
  });

  it("normalizes share tracking so the same URL is searched once", () => {
    const a=linkedInAutoResearchUrl("https://www.linkedin.com/in/nidalhamida?utm_source=app");
    const b=linkedInAutoResearchUrl("https://linkedin.com/in/nidalhamida#about");
    expect(a).toBe(b);
  });

  it("starts research from paste or mobile change without a button press", () => {
    const route=readFileSync(new URL("../src/routes/_app.scan.tsx", import.meta.url), "utf8");
    expect(route).toContain("onChange={(e) => updateLinkedInInput(e.target.value)}");
    expect(route).toContain("updateLinkedInInput(pasted, true)");
    expect(route).toContain("delay: pasted ? 75 : 900");
    expect(route).toContain("void runAutofill(automaticResearch.url)");
    expect(route).toContain("researchRequestSequence.current += 1");
    expect(route).toContain("if (requestId !== researchRequestSequence.current) return");
    expect(route).toContain("Research Public Web"); // Manual fallback remains.
  });
});
