import { describe, expect, it } from "vitest";
import { evidenceCoverage } from "./evidence-coverage";
import type { Mindprint, EvidenceRecord } from "../types";
describe("evidence coverage", () => {
  it("reports zero for empty scans without dividing by zero", () => {
    expect(evidenceCoverage({ sources: [], evidence: [] } as unknown as Mindprint).coveragePercent).toBe(0);
  });
  it("counts source-backed observations and missing source gaps separately", () => {
    const evidence = [
      { id: "a", sourceId: "one", rawExcerpt: "The team meets weekly.", normalizedSignal: "Weekly meetings", observationType: "observed" },
      { id: "b", sourceId: "one", rawExcerpt: "Absent text", normalizedSignal: "Unverified", observationType: "inferred" },
    ] as EvidenceRecord[];
    const scan = { evidence, sources: [{ id: "one", name: "Notes", text: "The team meets weekly.", date: "2026-10-31" }] } as unknown as Mindprint;
    expect(evidenceCoverage(scan)).toMatchObject({ total: 2, cited: 1, needsSource: 1, coveragePercent: 50, sourceCount: 1, missingObservationIds: ["b"] });
  });
});
