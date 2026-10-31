import { describe, expect, it } from "vitest";
import { citeObservation } from "./observation-citations";
import type { EvidenceRecord, Mindprint } from "../types";
const evidence = { id: "e1", sourceId: "s1", rawExcerpt: "We review results weekly.", normalizedSignal: "Mentions weekly reviews", observationType: "observed" } as EvidenceRecord;
const scan = { sources: [{ id: "s1", name: "Team note", text: "We review results weekly.", date: "2026-10-01", type: "meeting_notes", observationType: "observed", reliability: 0.8 }], evidence: [evidence] } as Mindprint;
describe("source-backed observations", () => {
  it("cites an excerpt present in the actual source", () => {
    const result = citeObservation(evidence, scan, ["notebook-14"]);
    expect(result.status).toBe("source-backed");
    expect(result.citations[0].sourceName).toBe("Team note");
    expect(result.researchContext).toHaveLength(1);
  });
  it("does not treat research as proof of an individual observation", () => {
    const result = citeObservation({ ...evidence, rawExcerpt: "Not in source" }, scan, ["notebook-14"]);
    expect(result.status).toBe("needs-source");
    expect(result.citations).toHaveLength(0);
  });
  it("does not cite unreviewed research", () => {
    expect(citeObservation(evidence, scan, ["notebook-01"]).researchContext).toHaveLength(0);
  });
});
