import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { HOMEPAGE_SHOWCASE, homepagePortraitUrl, homepageShowcaseUrl, homepageShowcaseFallback, verifiedExamplePortrait, verifiedExamplePortraitSources } from "./homepage-showcase";
import { PUBLIC_EXAMPLES } from "./public-examples";

describe("homepage Mindprint portraits", () => {
  it("keeps four real owner-shared report links and the four original editorial examples", () => {
    expect(HOMEPAGE_SHOWCASE).toHaveLength(4);
    expect(PUBLIC_EXAMPLES.map(example => example.name)).toEqual([
      "Alex Hormozi", "Codie Sanchez", "Gary Vaynerchuk", "Justin Welsh",
    ]);
    expect(new Set(HOMEPAGE_SHOWCASE.map(item => item.token)).size).toBe(4);
    for (const item of HOMEPAGE_SHOWCASE) expect(homepageShowcaseUrl(item.token)).toContain("/shared-intel/");
    for (const item of PUBLIC_EXAMPLES) expect(item.portrait).toMatch(/^https:\/\//);
  });

  it("always provides names, portraits and safe public example URLs for all four curated slots", () => {
    const cards = homepageShowcaseFallback();
    expect(cards.map(card => card.name)).toEqual([
      "Alex Hormozi", "Codie Sanchez", "Gary Vaynerchuk", "Justin Welsh",
    ]);
    expect(cards.map(card => card.url)).toEqual([
      "/examples/alex-hormozi", "/examples/codie-sanchez",
      "/examples/gary-vaynerchuk", "/examples/justin-welsh",
    ]);
    expect(cards.every(card => !card.isSharedReport)).toBe(true);
    for (const card of cards) {
      expect(card.headline.length).toBeGreaterThan(10);
      expect(card.portraitSources.length).toBeGreaterThanOrEqual(2);
      expect(card.photoUrl).toBe(card.portraitSources[0]);
      expect(card.fallbackPhotoUrl).toBe(card.portraitSources[1]);
      expect(card.portraitSources.every(photo => photo.startsWith("https://"))).toBe(true);
    }
  });

  it("keeps the complete owner signature and all four live outbound links in the footer", () => {
    const route = readFileSync(new URL("../../routes/index.tsx", import.meta.url), "utf8");
    expect(route).toContain('aria-label="Owner and professional links"');
    expect(route).toContain("Joseph Toney");
    expect(route).toContain("AI Systems Architect");
    expect(route).toContain("MS, BA, IBM AI Coding Certified");
    expect(route).toContain("https://askintros.vip/");
    expect(route).toContain("https://obsidianvibe.live/");
    expect(route).toContain("https://aetheris.technology/");
    expect(route).toContain("https://www.linkedin.com/in/thejosephtoney");
    expect(route.indexOf("<footer")).toBeGreaterThan(route.indexOf("<QualificationCheck />"));
  });

  it("accepts HTTPS public photos and bounded uploaded image data", () => {
    expect(homepagePortraitUrl("https://media.licdn.com/dms/image/abc")).toContain("https://");
    expect(homepagePortraitUrl("data:image/jpeg;base64,aGVsbG8=")).toBe("data:image/jpeg;base64,aGVsbG8=");
    expect(homepagePortraitUrl("data:image/webp;base64,aGVsbG8=")).toBe("data:image/webp;base64,aGVsbG8=");
    expect(homepagePortraitUrl("http://example.com/photo.jpg")).toBe("");
    expect(homepagePortraitUrl("javascript:alert(1)")).toBe("");
    expect(homepagePortraitUrl("data:image/svg+xml;base64,aGVsbG8=")).toBe("");
    expect(homepagePortraitUrl("data:image/jpeg;base64," + "A".repeat(310_000))).toBe("");
  });

  it("never assigns a public figure's photo to an uncorroborated identity", () => {
    expect(verifiedExamplePortrait("Alex Hormozi", "Acquisition.com")).toBe(PUBLIC_EXAMPLES[0].portrait);
    expect(verifiedExamplePortrait("Codie Sanchez", "Contrarian Thinking")).toBe(PUBLIC_EXAMPLES[1].portrait);
    expect(verifiedExamplePortrait("Gary Vaynerchuk", "VaynerMedia")).toBe(PUBLIC_EXAMPLES[2].portrait);
    expect(verifiedExamplePortrait("Justin Welsh", "Independent business")).toBe(PUBLIC_EXAMPLES[3].portrait);
    expect(verifiedExamplePortrait("Codie Sanchez", "Unknown Company")).toBe("");
    expect(verifiedExamplePortrait("Different person", "Acquisition.com")).toBe("");
  });

  it("shows exactly one featured report grid, removing the duplicate examples", () => {
    const route = readFileSync(new URL("../../routes/index.tsx", import.meta.url), "utf8");
    expect(route).toContain("Mindprints");
    expect(route).toContain("FeaturedReportCard");
    expect(route).toContain("featuredReports.map");
    expect(route).not.toContain("Public Figure Examples");
    expect(route).not.toContain("ExampleThumbnail");
    expect(route).not.toContain("PUBLIC_EXAMPLES.map");
    expect(route).toContain("setImageIndex(i => i + 1)");
  });

  it("keeps the proof-first brain, four Mindprints, Golden PDF examples, and the qualification intake", () => {
    const route = readFileSync(new URL("../../routes/index.tsx", import.meta.url), "utf8");
    const qualification = readFileSync(new URL("../../components/mp/qualification-check.tsx", import.meta.url), "utf8");
    expect(route).toContain("Rules to qualify first");
    expect(route).toContain("No exceptions");
    expect(route).toContain("Stop Guessing.");
    expect(route).toContain("Start Knowing.");
    expect(route).toContain("<HomepageBrain />");
    expect(route).toContain("featuredReports.map");
    expect(route).toContain("goldenReportExamples.map");
    expect(route).toContain('href={"/golden-reports/" + report.id + ".pdf"}');
    expect(route).toContain("<QualificationCheck />");
    expect(route).not.toContain("<PublicScanFunnel />");
    expect(qualification).toContain("submitQualifiedInterest");
    expect(qualification).toContain("contact");
    expect(qualification).toContain("Three"); // audience eligibility is verified in the same component.
  });

  it("gives all four exact featured identities verified portrait fallbacks", () => {
    const identities = [
      ["Alex Hormozi", "featured-01"],
      ["Codie A. Sanchez", "featured-02"],
      ["Gary Vaynerchuk", "featured-03"],
      ["Justin Welsh", "featured-04"],
    ] as const;
    for (let i = 0; i < identities.length; i++) {
      const [name, id] = identities[i];
      const sources = verifiedExamplePortraitSources(name, "LinkedIn", "", undefined, id);
      expect(sources).toEqual([PUBLIC_EXAMPLES[i].portrait, PUBLIC_EXAMPLES[i].portraitFallback]);
    }
    expect(verifiedExamplePortraitSources("Different Person", "LinkedIn", "", undefined, "featured-02")).toEqual([]);
    expect(verifiedExamplePortraitSources("Codie A. Sanchez", "LinkedIn", "", undefined, "featured-03")).toEqual([]);
  });

  it("gives all four examples a backup face thumbnail", () => {
    for (const example of PUBLIC_EXAMPLES) {
      expect(example.portraitFallback).toMatch(/^https:\/\//);
      expect(example.portraitFallback).not.toBe(example.portrait);
    }
  });

  it("does not auto-run portrait searches on library load and preserves uploaded images", () => {
    const library = readFileSync(new URL("../../routes/_app.mindprints.index.tsx", import.meta.url), "utf8");
    expect(library).toContain("findLinkedInPhoto");
    expect(library).not.toContain("void fillMissingPortraits(false)");
    expect(library).toContain("Find / refresh face photos");
    expect(library).toContain('mp.subject.photoSource === "uploaded"');
  });

  it("reuses exact-profile photos returned by the configured scanning connections", () => {
    const scan = readFileSync(new URL("./autofill.functions.ts", import.meta.url), "utf8");
    expect(scan).toContain("const photoUrl = directProfile?.photoUrl ?? exactListing?.photoUrl");
    expect(scan).not.toContain("fetchLinkedInPhoto(");
    expect(scan).not.toContain("photoPromise");
    const scanPage = readFileSync(new URL("../../routes/_app.scan.tsx", import.meta.url), "utf8");
    expect(scanPage).toContain("const discoveredPhoto = !photoUrl");
    expect(scanPage).toContain("const savedPortrait = photoUrl || discoveredPhoto");
  });
});
