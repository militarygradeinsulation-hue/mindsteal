import { describe, expect, it } from "vitest";
import type { CompanyWorkspace } from "../types";
import { importWorkflowEvidence } from "./workflow-evidence";
import { validateEvidenceGraph } from "./evidence-graph";
const workspace = {
  id: "org", members: [{ id: "a" }, { id: "b" }],
  relationships: [
    { id: "one", fromMemberId: "a", toMemberId: "b", type: "handoff", status: "confirmed", evidence: "Documented handoff in process notes", updatedAt: "2026-10-31" },
    { id: "two", fromMemberId: "b", toMemberId: "a", type: "collaborates", status: "confirmed", updatedAt: "2026-10-31" },
  ],
} as CompanyWorkspace;
describe("workflow evidence", () => {
  it("links confirmed relationships to source notes", () => {
    const result = importWorkflowEvidence(workspace);
    expect(result.connections[0]).toMatchObject({ confirmed: true, kind: "hands_off_to", evidenceIds: ["workflow:one"] });
    expect(result.connections[1].confirmed).toBe(false);
    expect(result.excluded).toHaveLength(1);
    expect(validateEvidenceGraph({ organizationId: "org", evidence: result.evidence, connections: result.connections, findings: [], decisions: [], outcomes: [] })).toEqual([]);
  });
  it("rejects references to missing members", () => {
    const result = importWorkflowEvidence({ ...workspace, relationships: [{ ...workspace.relationships![0], toMemberId: "unknown" }] });
    expect(result.connections).toHaveLength(0);
    expect(result.excluded).toHaveLength(1);
  });
});
