import type { CompanyWorkspace } from "../types";
import type { EvidenceRecord, RoleConnection, RelationKind } from "./evidence-graph";

export interface WorkflowEvidence {
  evidence: EvidenceRecord[];
  connections: RoleConnection[];
  excluded: { id: string; reason: string }[];
}

/** Only explicitly entered workplace links are considered; no behavioral inference. */
export function importWorkflowEvidence(workspace: CompanyWorkspace): WorkflowEvidence {
  const evidence: EvidenceRecord[] = [];
  const connections: RoleConnection[] = [];
  const excluded: WorkflowEvidence["excluded"] = [];
  const members = new Set(workspace.members.map(m => m.id));
  const kinds: Record<string, RelationKind> = {
    collaborates: "collaborates_with",
    handoff: "hands_off_to",
    reports_to: "reports_to",
  };
  for (const link of workspace.relationships ?? []) {
    if (link.deletedAt) continue;
    if (!members.has(link.fromMemberId) || !members.has(link.toMemberId) || link.fromMemberId === link.toMemberId) {
      excluded.push({ id: link.id, reason: "Missing or invalid member reference" });
      continue;
    }
    const excerpt = link.evidence?.trim();
    const sourceId = "workflow:" + link.id;
    if (excerpt) {
      evidence.push({
        id: sourceId, organizationId: workspace.id, sourceId: link.id,
        sourceLabel: "Company workflow record", kind: "operational_record",
        excerpt, capturedAt: link.updatedAt || link.createdAt,
      });
    }
    const confirmed = link.status === "confirmed" && !!excerpt;
    if (link.status === "confirmed" && !excerpt) excluded.push({ id: link.id, reason: "Confirmation lacks supporting source notes" });
    connections.push({
      id: link.id, organizationId: workspace.id, fromRoleId: link.fromMemberId,
      toRoleId: link.toMemberId, kind: kinds[link.type],
      evidenceIds: excerpt ? [sourceId] : [], confirmed,
    });
  }
  return { evidence, connections, excluded };
}
