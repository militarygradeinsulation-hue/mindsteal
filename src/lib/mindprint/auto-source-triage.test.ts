import { describe, expect, it } from "vitest";
import { triagePublicSources } from "./auto-source-triage";
import type { ResearchHit } from "./research-attribution";

const linkedIn = "https://www.linkedin.com/in/sibel-terhaar";
const person = "Sibel Terhaar";
const company = "Example Editorial";
const profileText = ("Sibel Terhaar works with Example Editorial on publishing research, public interviews and community programs. " +
  "She has several documented professional appearances and publications. ").repeat(2);
const profile = (overrides: Partial<ResearchHit> = {}): ResearchHit => ({
  url: "https://publication.example.com/team/sibel-terhaar",
  title: "Sibel Terhaar at Example Editorial",
  description: "Public team biography of Sibel Terhaar",
  markdown: profileText,
  ...overrides,
});

describe("automatic public source triage", () => {
  it("auto-adds accessible corroborated content without manual review", async () => {
    let fetched = 0;
    const result = await triagePublicSources({
      hits: [profile()], linkedinUrl: linkedIn, name: person, company,
      retrieve: async () => { fetched++; return null; },
    });
    expect(result.autoAdded).toBe(1);
    expect(result.accepted[0].attribution).toBe("name_and_company");
    expect(result.review).toHaveLength(0);
    expect(result.excluded).toBe(0);
    expect(fetched).toBe(0); // Already scraped by search provider
  });
  it("fetches a matching candidate without readable markdown and automatically adds it when corroborated", async () => {
    const hit = profile({ markdown: undefined });
    const result = await triagePublicSources({
      hits: [hit], linkedinUrl: linkedIn, name: person, company,
      retrieve: async url => url === hit.url ? profileText : null,
    });
    expect(result.retrieved).toBe(1);
    expect(result.accepted).toHaveLength(1);
    expect(result.attempted).toBe(1);
  });
  it("removes inaccessible and unrelated links from the active queue", async () => {
    const hits = [
      profile({ url: "https://publication.example.com/team/sibel-terhaar", markdown: undefined }),
      { url: "https://youtube.com/watch?v=77", title: "Low Profile Fishing Holder", description: "How to print a board holder" },
    ];
    const result = await triagePublicSources({
      hits, linkedinUrl: linkedIn, name: person, company, retrieve: async () => null,
    });
    expect(result.autoAdded).toBe(0);
    expect(result.review).toEqual([]);
    expect(result.inaccessible).toBe(1);
    expect(result.excluded).toBe(2);
  });
  it("keeps a readable author page with only a weaker identity match in optional review rather than assuming authorship", async () => {
    const hit = profile({ title: "Sibel Terhaar author profile", markdown: ("Sibel Terhaar is an author of published books. " +
      "This editorial biography covers several public talks and published writings. ").repeat(3) });
    const result = await triagePublicSources({
      hits: [hit], linkedinUrl: linkedIn, name: person, company: "",
      retrieve: async () => null,
    });
    expect(result.autoAdded).toBe(0);
    expect(result.ambiguous).toBe(1);
    expect(result.review[0].url).toBe(hit.url);
  });
  it("does not automatically attribute namesakes or copied search snippets", async () => {
    const hits = [
      { url: "https://other.example.com/sport", title: "Other Sibel Terhaar", markdown: ("Sibel Terhaar enjoys sports and teaches kayaking. ").repeat(4) },
      { url: "https://youtube.com/watch?v=19", title: "Low Profile Holder", description: "Print a device" },
    ];
    const result = await triagePublicSources({
      hits, linkedinUrl: linkedIn, name: person, company,
      retrieve: async () => null,
    });
    expect(result.autoAdded).toBe(0);
    expect(result.review.length).toBeLessThanOrEqual(1);
  });
  it("canonicalizes duplicate URLs and enforces retrieval budget", async () => {
    const originals = [profile({ markdown: undefined }), profile({
      url: "https://publication.example.com/team/sibel-terhaar/", markdown: undefined
    }), ...Array.from({ length: 10 }, (_, i) => ({
      url: "https://example.org/posts/item" + i, title: "Sibel Terhaar professional interview",
      description: "Short result, requires retrieval",
    }))];
    let called = 0;
    const result = await triagePublicSources({
      hits: originals, linkedinUrl: linkedIn, name: person, company,
      budget: 2, concurrency: 2,
      retrieve: async () => { called++; return profileText; },
    });
    expect(result.examined).toBe(11);
    expect(called).toBe(2);
    expect(result.attempted).toBe(2);
  });
});
