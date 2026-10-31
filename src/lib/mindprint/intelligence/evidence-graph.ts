/** Mindprint intelligence foundation: deterministic, source-backed, tenant-scoped models. */
export type EvidenceKind = "golden_report" | "professional_text" | "operational_record" | "verified_self_report";
export type FindingStatus = "hypothesis" | "corroborated" | "contradicted" | "validated";
export type RelationKind = "reports_to" | "approves" | "depends_on" | "hands_off_to" | "collaborates_with";
export interface EvidenceRecord {
  id: string; organizationId: string; sourceId: string; sourceLabel: string;
  kind: EvidenceKind; excerpt: string; capturedAt: string; subjectId?: string;
  consentReference?: string;
}
export interface Finding {
  id: string; organizationId: string; statement: string; status: FindingStatus;
  supportingEvidenceIds: string[]; contradictingEvidenceIds: string[];
  alternativeExplanations: string[]; createdAt: string;
}
export interface RoleConnection {
  id: string; organizationId: string; fromRoleId: string; toRoleId: string;
  kind: RelationKind; evidenceIds: string[]; confirmed: boolean;
}
export interface DecisionRecord {
  id: string; organizationId: string; title: string; alternatives: string[];
  assumptions: string[]; evidenceIds: string[]; expectedMeasures: string[];
  createdAt: string;
}
export interface OutcomeRecord {
  id: string; organizationId: string; decisionId: string; measuredAt: string;
  measure: string; baseline: number; actual: number; unit: string;
}
export interface EvidenceGraph {
  organizationId: string; evidence: EvidenceRecord[]; findings: Finding[];
  connections: RoleConnection[]; decisions: DecisionRecord[]; outcomes: OutcomeRecord[];
}
export interface FindingReview {
  finding: Finding; supporting: EvidenceRecord[]; contradicting: EvidenceRecord[];
  missingEvidenceIds: string[]; hasContradiction: boolean; readyForReview: boolean;
}
const unique = (items: string[]) => [...new Set(items)];
/** Reject cross-tenant references and duplicate IDs; never fabricate missing evidence. */
export function validateEvidenceGraph(graph: EvidenceGraph): string[] {
  const errors: string[] = [];
  const evidenceIds = new Set<string>();
  const decisionIds = new Set<string>();
  const seen = new Set<string>();
  for (const [kind, records] of [
    ["evidence", graph.evidence], ["finding", graph.findings],
    ["connection", graph.connections], ["decision", graph.decisions], ["outcome", graph.outcomes],
  ] as const) {
    for (const record of records) {
      if (record.organizationId !== graph.organizationId) errors.push(`${kind} ${record.id}: organization mismatch`);
      const key = `${kind}:${record.id}`;
      if (seen.has(key)) errors.push(`duplicate ${key}`);
      seen.add(key);
    }
  }
  for (const e of graph.evidence) {
    evidenceIds.add(e.id);
    if (!e.sourceId || !e.sourceLabel || !e.excerpt.trim()) errors.push(`evidence ${e.id}: source and excerpt required`);
    if (e.kind === "verified_self_report" && !e.consentReference) errors.push(`evidence ${e.id}: consent reference required`);
  }
  for (const d of graph.decisions) decisionIds.add(d.id);
  for (const f of graph.findings) {
    if (!f.statement.trim()) errors.push(`finding ${f.id}: statement required`);
    if (!f.supportingEvidenceIds.length) errors.push(`finding ${f.id}: no supporting evidence`);
    for (const id of unique([...f.supportingEvidenceIds, ...f.contradictingEvidenceIds])) {
      if (!evidenceIds.has(id)) errors.push(`finding ${f.id}: missing evidence ${id}`);
    }
  }
  for (const c of graph.connections) {
    if (!c.fromRoleId || !c.toRoleId) errors.push(`connection ${c.id}: role IDs required`);
    if (c.confirmed && !c.evidenceIds.length) errors.push(`connection ${c.id}: confirmed without evidence`);
    for (const id of c.evidenceIds) if (!evidenceIds.has(id)) errors.push(`connection ${c.id}: missing evidence ${id}`);
  }
  for (const d of graph.decisions) for (const id of d.evidenceIds) {
    if (!evidenceIds.has(id)) errors.push(`decision ${d.id}: missing evidence ${id}`);
  }
  for (const o of graph.outcomes) {
    if (!decisionIds.has(o.decisionId)) errors.push(`outcome ${o.id}: missing decision ${o.decisionId}`);
    if (![o.baseline, o.actual].every(Number.isFinite)) errors.push(`outcome ${o.id}: nonfinite measurement`);
  }
  return errors;
}
export function reviewFinding(graph: EvidenceGraph, findingId: string): FindingReview | null {
  const finding = graph.findings.find(f => f.id === findingId);
  if (!finding) return null;
  const byId = new Map(graph.evidence.filter(e => e.organizationId === graph.organizationId).map(e => [e.id, e]));
  const supporting = finding.supportingEvidenceIds.map(id => byId.get(id)).filter((e): e is EvidenceRecord => !!e);
  const contradicting = finding.contradictingEvidenceIds.map(id => byId.get(id)).filter((e): e is EvidenceRecord => !!e);
  const missingEvidenceIds = unique([...finding.supportingEvidenceIds, ...finding.contradictingEvidenceIds]).filter(id => !byId.has(id));
  return { finding, supporting, contradicting, missingEvidenceIds, hasContradiction: contradicting.length > 0,
    readyForReview: supporting.length > 0 && missingEvidenceIds.length === 0 && finding.organizationId === graph.organizationId };
}
/** Scenario arithmetic only: not a causal estimate or probability. */
export function calculateLaborScenario(monthlyVolume: number, hoursSavedPerCase: number, loadedHourlyCost: number) {
  if (![monthlyVolume, hoursSavedPerCase, loadedHourlyCost].every(n => Number.isFinite(n) && n >= 0)) {
    throw new Error("Scenario inputs must be finite nonnegative numbers");
  }
  return { annualHours: monthlyVolume * 12 * hoursSavedPerCase,
    annualLaborValue: monthlyVolume * 12 * hoursSavedPerCase * loadedHourlyCost,
    isValidatedForecast: false as const };
}
