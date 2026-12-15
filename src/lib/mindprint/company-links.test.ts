import { describe, expect, it } from "vitest";
import { companyLinksFromHits } from "./company-links";

describe("official company and competitor links", () => {
  it("finds a verified-looking employer website and LinkedIn company page from indexed results", () => {
    const links = companyLinksFromHits("Acme Manufacturing", [
      { url: "https://www.acme-manufacturing.com/about", title: "Acme Manufacturing | About Us",
        description: "Acme Manufacturing creates precision components." },
      { url: "https://www.linkedin.com/company/acme-manufacturing/", title: "Acme Manufacturing | LinkedIn",
        description: "Acme Manufacturing company overview and updates." },
    ]);
    expect(links.websiteUrl).toBe("https://www.acme-manufacturing.com/");
    expect(links.linkedInUrl).toBe("https://www.linkedin.com/company/acme-manufacturing/");
  });

  it("does not guess an official site, misclassify a directory or return a personal LinkedIn", () => {
    const links = companyLinksFromHits("Acme Manufacturing", [
      { url: "https://comparison-directory.com/acme", title: "Acme Manufacturing Competitors",
        description: "Compare Acme Manufacturing alternatives." },
      { url: "https://www.linkedin.com/in/acme-founder", title: "Acme Manufacturing founder",
        description: "Works at Acme Manufacturing." },
      { url: "https://www.linkedin.com/company/other-company", title: "Other Company",
        description: "Unrelated company." },
    ]);
    expect(links).toEqual({});
    expect(companyLinksFromHits("Company not provided", [])).toEqual({});
  });

  it("rejects private network URLs and unrelated company hostnames", () => {
    const links = companyLinksFromHits("Acme Manufacturing", [
      { url: "https://example.com", title: "Acme Manufacturing | Example",
        description: "Acme Manufacturing competitor briefing." },
      { url: "http://127.0.0.1/acme", title: "Acme Manufacturing", description: "Acme Manufacturing home" },
    ]);
    expect(links.websiteUrl).toBeUndefined();
  });
});
