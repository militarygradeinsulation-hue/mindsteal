import { describe, expect, it } from "vitest";
import { mergeCompetitiveLandscape } from "./competitor-merge";
import type { CompetitiveLandscape } from "./types";

const match = (name: string) => ({
  name, rationale: "Named in a public market comparison.", evidenceUrl: "https://example.com/" + name.toLowerCase(),
  evidenceTitle: "Comparison",
});
const landscape = (names: string[], status: CompetitiveLandscape["status"] = "partial"): CompetitiveLandscape => ({
  company: "Acme Manufacturing", status, researchedAt: "2026-11-08", sourceCount: names.length,
  note: "Source-backed candidates", competitors: names.map(match),
});
describe("incremental competitor updates", () => {
  it("retains previous competitors after failed or empty refresh", () => {
    const before = landscape(["Alpha", "Bravo"]);
    expect(mergeCompetitiveLandscape(before, landscape([], "unavailable"), "Acme Manufacturing")?.competitors).toEqual(before.competitors);
  });
  it("unions unique source-linked competitors without duplicating names", () => {
    const merged = mergeCompetitiveLandscape(landscape(["Alpha", "Bravo"]), landscape(["Bravo", "Charlie"]), "Acme Manufacturing");
    expect(merged?.competitors.map(x => x.name)).toEqual(["Alpha", "Bravo", "Charlie"]);
    expect(merged?.status).toBe("complete");
  });
  it("rejects an update for an unrelated employer", () => {
    const before = landscape(["Alpha"]);
    const unrelated = {...landscape(["Other"]), company: "Different Company"};
    expect(mergeCompetitiveLandscape(before, unrelated, "Acme Manufacturing")?.competitors).toEqual(before.competitors);
  });
  it("never invents competitors when no sources were returned", () => {
    expect(mergeCompetitiveLandscape(undefined, landscape([], "unavailable"), "Acme Manufacturing")?.competitors).toEqual([]);
  });
});
