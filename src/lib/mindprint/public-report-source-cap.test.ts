import { describe, expect, it } from "vitest";
import { fromEnrichment, MAX_PUBLIC_REPORT_SOURCES } from "./public-report";
import type { AutofillResult } from "./autofill.functions";

const at = "2026-11-05T00:17:37Z";
const longExcerpts = Array.from({ length: 10 }, (_, i) =>
  "Professional source paragraph " + i + ": This executive worked on a documented team project and describes the technical decisions, partners, delivery timeline and operational results."
);
const result = (n: number): AutofillResult => ({
  ok: true, name: "Jane Example", company: "Example Company", role: "Executive",
  headline: "Executive and founder", about: "", posts: [], photoUrl: null, searched: n, dossier: null,
  sources: Array.from({ length: n }, (_, i) => ({
    url: "https://publisher-" + i + ".example/people/jane",
    title: "Professional page " + i, kind: "article" as const,
    excerpts: longExcerpts.map(x => x + " Source " + i + "."),
  })),
});
describe("Garth-style public-source report parity", () => {
  it("does not truncate a broad provider search to the legacy 14-source limit", () => {
    const mp = fromEnrichment("", result(30), at);
    expect(MAX_PUBLIC_REPORT_SOURCES).toBe(35);
    expect(mp.sources).toHaveLength(30);
    expect(mp.sources[0].text).toContain("paragraph 9");
    expect(new Set(mp.sources.map(s => s.url)).size).toBe(30);
    expect(mp.sources.every(s => s.observationType === "observed")).toBe(true);
    expect(mp.sources.every(s => s.text.length > 500)).toBe(true);
  });
  it("bounds extreme results without discarding source attribution", () => {
    const mp = fromEnrichment("", result(48), at);
    expect(mp.sources).toHaveLength(MAX_PUBLIC_REPORT_SOURCES);
    expect(mp.sources.at(-1)?.url).toBe("https://publisher-34.example/people/jane");
  });
});
