/**
 * Evidence graph: typed evidence → finding → decision → outcome records scoped to one tenant.
 * Pure, deterministic helpers. Nothing here is a validated forecast or statistical model.
 */

export type EvidenceOrigin = "public_source" | "golden_report" | "owner_entered" | "private_self_report";

export interface EvidenceNode {
  kind: "evidence";
  id: string;
  tenantId: string;
  origin: EvidenceOrigin;
  excerpt: string;
  sourceRef?: string;
  /** Required when origin is private_self_report: ID of the recorded consent. */
  consentRef?: string;
  recordedAt: string;
}
export interface FindingNode { kind: "finding"; id: string; tenantId: string; statement: string; evidenceIds: string[]; confidence: number }
export interface DecisionNode { kind: "decision"; id: string; tenantId: string; title: string; findingIds: string[]; ownerMemberId?: string; decidedAt?: string }
export interface OutcomeNode { kind: "outcome"; id: string; tenantId: string; decisionId: string; metric: string; observed?: number; observedAt?: string }
export type EvidenceGraphNode = EvidenceNode | FindingNode | DecisionNode | OutcomeNode;

export interface EvidenceGraph { tenantId: string; evidence: EvidenceNode[]; findings: FindingNode[]; decisions: DecisionNode[]; outcomes: OutcomeNode[] }

export type GraphIssueCode = "invalid_tenant" | "tenant_mismatch" | "missing_evidence" | "missing_finding" | "missing_decision" | "missing_consent" | "invalid_confidence" | "duplicate_id";
export interface GraphIssue { code: GraphIssueCode; nodeId: string; detail: string }

const TENANT_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{2,63}$/;
export function isValidTenantId(id: unknown): id is string {
  return typeof id === "string" && TENANT_RE.test(id);
}

export function validateEvidenceGraph(g: EvidenceGraph): GraphIssue[] {
  const issues: GraphIssue[] = [];
  if (!isValidTenantId(g.tenantId)) issues.push({ code: "invalid_tenant", nodeId: String(g.tenantId), detail: "Tenant ID is missing or malformed." });
  const all: EvidenceGraphNode[] = [...g.evidence, ...g.findings, ...g.decisions, ...g.outcomes];
  const seen = new Set<string>();
  for (const n of all) {
    if (seen.has(n.id)) issues.push({ code: "duplicate_id", nodeId: n.id, detail: "Node ID is used more than once." });
    seen.add(n.id);
    if (n.tenantId !== g.tenantId) issues.push({ code: "tenant_mismatch", nodeId: n.id, detail: "Node belongs to a different tenant." });
  }
  const evidenceIds = new Set(g.evidence.map(e => e.id));
  const findingIds = new Set(g.findings.map(f => f.id));
  const decisionIds = new Set(g.decisions.map(d => d.id));
  for (const e of g.evidence) {
    if (e.origin === "private_self_report" && !e.consentRef?.trim()) issues.push({ code: "missing_consent", nodeId: e.id, detail: "Private self-report requires a consent reference." });
  }
  for (const f of g.findings) {
    if (!f.evidenceIds.length) issues.push({ code: "missing_evidence", nodeId: f.id, detail: "Finding cites no evidence." });
    for (const id of f.evidenceIds) if (!evidenceIds.has(id)) issues.push({ code: "missing_evidence", nodeId: f.id, detail: `Evidence ${id} not found.` });
    if (!(f.confidence >= 0 && f.confidence <= 1)) issues.push({ code: "invalid_confidence", nodeId: f.id, detail: "Confidence must be between 0 and 1." });
  }
  for (const d of g.decisions) {
    if (!d.findingIds.length) issues.push({ code: "missing_finding", nodeId: d.id, detail: "Decision cites no finding." });
    for (const id of d.findingIds) if (!findingIds.has(id)) issues.push({ code: "missing_finding", nodeId: d.id, detail: `Finding ${id} not found.` });
  }
  for (const o of g.outcomes) if (!decisionIds.has(o.decisionId)) issues.push({ code: "missing_decision", nodeId: o.id, detail: `Decision ${o.decisionId} not found.` });
  return issues;
}

export interface ScenarioInput { baseline: number; adjustments: { label: string; deltaPct: number }[] }
export interface ScenarioResult { label: "Deterministic scenario — not validated forecasting"; baseline: number; result: number; steps: { label: string; deltaPct: number; value: number }[] }

/** Applies owner-entered percentage adjustments in order. Arithmetic only; not a prediction. */
export function calculateScenario(input: ScenarioInput): ScenarioResult {
  if (!Number.isFinite(input.baseline)) throw new Error("Baseline must be a finite number.");
  let value = input.baseline;
  const steps = input.adjustments.map(a => {
    if (!Number.isFinite(a.deltaPct)) throw new Error(`Adjustment "${a.label}" must be finite.`);
    value = Math.round(value * (1 + a.deltaPct / 100) * 100) / 100;
    return { label: a.label, deltaPct: a.deltaPct, value };
  });
  return { label: "Deterministic scenario — not validated forecasting", baseline: input.baseline, result: value, steps };
}
