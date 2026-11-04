import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { HOMEPAGE_SHOWCASE, homepagePortraitUrl, homepageShowcaseUrl, verifiedExamplePortrait } from "./homepage-showcase";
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

  it("renders the public-figure thumbnails separately from real report cards", () => {
    const route = readFileSync(new URL("../../routes/index.tsx", import.meta.url), "utf8");
    expect(route).toContain("FeaturedReportCard");
    expect(route).toContain("ExampleThumbnail");
    expect(route).toContain("PUBLIC_EXAMPLES.map");
    expect(route).toContain("featuredReports.map");
  });

  it("gives all four examples a backup face thumbnail", () => {
    for (const example of PUBLIC_EXAMPLES) {
      expect(example.portraitFallback).toMatch(/^https:\/\//);
      expect(example.portraitFallback).not.toBe(example.portrait);
    }
  });

  it("backfills older saved Mindprint portraits but preserves uploaded images", () => {
    const library = readFileSync(new URL("../../routes/_app.mindprints.index.tsx", import.meta.url), "utf8");
    expect(library).toContain("findLinkedInPhoto");
    expect(library).toContain("void fillMissingPortraits(false)");
    expect(library).toContain("Find / refresh face photos");
    expect(library).toContain('mp.subject.photoSource === "uploaded"');
  });

  it("attempts automatic exact-profile photo retrieval on all scan paths", () => {
    const scan = readFileSync(new URL("./autofill.functions.ts", import.meta.url), "utf8");
    expect(scan).toContain("const photoPromise = slug ? fetchLinkedInPhoto(data.url)");
    expect(scan).toContain("photoUrl: await photoPromise");
    expect(scan).toContain("        photoPromise,");
    const scanPage = readFileSync(new URL("../../routes/_app.scan.tsx", import.meta.url), "utf8");
    expect(scanPage).toContain("const discoveredPhoto = !photoUrl");
    expect(scanPage).toContain("const savedPortrait = photoUrl || discoveredPhoto");
  });
});
