/**
 * Decision and Influence Reconstruction.
 *
 * Operates on the existing, tenant-scoped EvidenceGraph (evidence-graph.ts) rather than a new
 * schema, so it already works for the company workspace's confirmed role connections and decision
 * ledger, and will work unchanged for any future per-person decision log. It only tallies what was
 * explicitly recorded — approvals, dependencies, decisions and their outcomes — and never infers
 * an org chart or a cause from the shape of the data.
 */
import type { EvidenceGraph } from "./evidence-graph";

export interface InfluenceNode {
  roleId: string;
  approves: number;
  approvedBy: number;
  dependsOn: number;
  dependedOnBy: number;
  reportsTo: number;
  reportedBy: number;
  confirmedEdges: number;
  unconfirmedEdges: number;
}

function node(map: Map<string, InfluenceNode>, id: string): InfluenceNode {
  if (!map.has(id)) {
    map.set(id, {
      roleId: id,
      approves: 0,
      approvedBy: 0,
      dependsOn: 0,
      dependedOnBy: 0,
      reportsTo: 0,
      reportedBy: 0,
      confirmedEdges: 0,
      unconfirmedEdges: 0,
    });
  }
  return map.get(id)!;
}

/** Tallies only recorded connections. Ranked by incoming approval/dependency load, highest first. */
export function buildInfluenceMap(graph: EvidenceGraph): InfluenceNode[] {
  const nodes = new Map<string, InfluenceNode>();
  for (const c of graph.connections) {
    const from = node(nodes, c.fromRoleId);
    const to = node(nodes, c.toRoleId);
    if (c.confirmed) {
      from.confirmedEdges += 1;
      to.confirmedEdges += 1;
    } else {
      from.unconfirmedEdges += 1;
      to.unconfirmedEdges += 1;
    }
    if (c.kind === "approves") {
      from.approves += 1;
      to.approvedBy += 1;
    }
    if (c.kind === "depends_on") {
      from.dependsOn += 1;
      to.dependedOnBy += 1;
    }
    if (c.kind === "reports_to") {
      from.reportsTo += 1;
      to.reportedBy += 1;
    }
  }
  return [...nodes.values()].sort(
    (a, b) => b.approvedBy + b.dependedOnBy - (a.approvedBy + a.dependedOnBy),
  );
}

export interface StallFlag {
  kind: "awaiting_outcome" | "unconfirmed_dependency";
  id: string;
  detail: string;
}

/** Structural flags only — never estimates elapsed time or blames a role for a stall. */
export function detectStalls(graph: EvidenceGraph): StallFlag[] {
  const flags: StallFlag[] = [];
  for (const d of graph.decisions) {
    if (!graph.outcomes.some((o) => o.decisionId === d.id)) {
      flags.push({
        kind: "awaiting_outcome",
        id: d.id,
        detail: `Decision "${d.title}" has no recorded outcome yet.`,
      });
    }
  }
  for (const c of graph.connections) {
    if (!c.confirmed && (c.kind === "approves" || c.kind === "depends_on")) {
      flags.push({
        kind: "unconfirmed_dependency",
        id: c.id,
        detail: `${c.kind.replace("_", " ")} link from ${c.fromRoleId} to ${c.toRoleId} is unconfirmed.`,
      });
    }
  }
  return flags;
}

/** A role many others approve through or depend on, carried mostly by unconfirmed links, is a concentration risk — not a proven bottleneck. */
export function identifyConcentrationRisk(
  nodes: InfluenceNode[],
  minIncoming = 3,
): InfluenceNode[] {
  return nodes.filter(
    (n) => n.approvedBy + n.dependedOnBy >= minIncoming && n.unconfirmedEdges > n.confirmedEdges,
  );
}
