import { describe, expect, it } from "vitest";
import type {
  EvidenceGraph,
  RoleConnection,
  DecisionRecord,
  OutcomeRecord,
} from "./evidence-graph";
import {
  buildInfluenceMap,
  detectStalls,
  identifyConcentrationRisk,
} from "./influence-reconstruction";

const empty = (): EvidenceGraph => ({
  organizationId: "org-1",
  evidence: [],
  findings: [],
  connections: [],
  decisions: [],
  outcomes: [],
});
const link = (overrides: Partial<RoleConnection>): RoleConnection => ({
  id: "c1",
  organizationId: "org-1",
  fromRoleId: "a",
  toRoleId: "b",
  kind: "approves",
  evidenceIds: [],
  confirmed: true,
  ...overrides,
});

describe("buildInfluenceMap", () => {
  it("tallies approval and dependency direction correctly", () => {
    const graph = {
      ...empty(),
      connections: [link({ id: "c1", fromRoleId: "a", toRoleId: "b", kind: "approves" })],
    };
    const nodes = buildInfluenceMap(graph);
    const a = nodes.find((n) => n.roleId === "a")!;
    const b = nodes.find((n) => n.roleId === "b")!;
    expect(a.approves).toBe(1);
    expect(b.approvedBy).toBe(1);
  });

  it("ranks the role with the most incoming approval/dependency load first", () => {
    const graph = {
      ...empty(),
      connections: [
        link({ id: "c1", fromRoleId: "a", toRoleId: "hub", kind: "approves" }),
        link({ id: "c2", fromRoleId: "b", toRoleId: "hub", kind: "depends_on" }),
        link({ id: "c3", fromRoleId: "c", toRoleId: "d", kind: "reports_to" }),
      ],
    };
    const [top] = buildInfluenceMap(graph);
    expect(top.roleId).toBe("hub");
  });
});

describe("detectStalls", () => {
  it("flags a decision with no recorded outcome", () => {
    const decision: DecisionRecord = {
      id: "d1",
      organizationId: "org-1",
      title: "Pilot workflow",
      alternatives: [],
      assumptions: [],
      evidenceIds: [],
      expectedMeasures: [],
      createdAt: "2026-10-01",
    };
    const graph = { ...empty(), decisions: [decision] };
    const flags = detectStalls(graph);
    expect(flags).toEqual([
      { kind: "awaiting_outcome", id: "d1", detail: expect.stringContaining("Pilot workflow") },
    ]);
  });

  it("does not flag a decision once an outcome is recorded", () => {
    const decision: DecisionRecord = {
      id: "d1",
      organizationId: "org-1",
      title: "Pilot workflow",
      alternatives: [],
      assumptions: [],
      evidenceIds: [],
      expectedMeasures: [],
      createdAt: "2026-10-01",
    };
    const outcome: OutcomeRecord = {
      id: "o1",
      organizationId: "org-1",
      decisionId: "d1",
      measuredAt: "2026-11-01",
      measure: "Hours",
      baseline: 5,
      actual: 4,
      unit: "hours",
    };
    const graph = { ...empty(), decisions: [decision], outcomes: [outcome] };
    expect(detectStalls(graph)).toEqual([]);
  });

  it("flags unconfirmed approval and dependency links but not confirmed or reports_to links", () => {
    const graph = {
      ...empty(),
      connections: [
        link({ id: "c1", kind: "approves", confirmed: false }),
        link({ id: "c2", kind: "depends_on", confirmed: false }),
        link({ id: "c3", kind: "approves", confirmed: true }),
        link({ id: "c4", kind: "reports_to", confirmed: false }),
      ],
    };
    const flags = detectStalls(graph).filter((f) => f.kind === "unconfirmed_dependency");
    expect(flags.map((f) => f.id).sort()).toEqual(["c1", "c2"]);
  });
});

describe("identifyConcentrationRisk", () => {
  it("flags a role with heavy incoming load carried mostly by unconfirmed links", () => {
    const nodes = [
      {
        roleId: "hub",
        approves: 0,
        approvedBy: 2,
        dependsOn: 0,
        dependedOnBy: 2,
        reportsTo: 0,
        reportedBy: 0,
        confirmedEdges: 1,
        unconfirmedEdges: 3,
      },
    ];
    expect(identifyConcentrationRisk(nodes).map((n) => n.roleId)).toEqual(["hub"]);
  });

  it("does not flag a role whose incoming load is mostly confirmed", () => {
    const nodes = [
      {
        roleId: "hub",
        approves: 0,
        approvedBy: 2,
        dependsOn: 0,
        dependedOnBy: 2,
        reportsTo: 0,
        reportedBy: 0,
        confirmedEdges: 4,
        unconfirmedEdges: 1,
      },
    ];
    expect(identifyConcentrationRisk(nodes)).toEqual([]);
  });
});
