import type { AppState, EvidenceRecord, ReportVersion } from "./types";
import { extractEvidence, extractCommunicationSamples } from "./extract";
import { buildModel, snapshotOf } from "./model";
import { withRecoveredProfessionalFacts } from "./dossier-recovery";

/** Rebuild a saved report atomically; the report's URL and source material survive. */
export function regenerateReport(state: AppState, reportId: string, now: string, snapshotId: string): AppState {
  const report = state.reports.find((r) => r.id === reportId);
  if (!report) throw new Error("This report no longer exists. Return to Reports and try again.");
  const mp = state.mindprints.find((m) => m.id === report.mindprintId);
  if (!mp) throw new Error("This report's Mindprint is missing. Restore the Mindprint before regenerating.");
  const records = new Map<string, EvidenceRecord>();
  for (const e of [...mp.evidence, ...extractEvidence(mp.sources.filter((s) => s.observationType !== "inferred")), ...extractCommunicationSamples(mp)]) {
    const key = `${e.sourceId}:${e.rawExcerpt.trim()}`;
    const previous = records.get(key);
    records.set(key, previous ? { ...previous, signals: [...new Set([...previous.signals, ...e.signals])] } : e);
  }
  const rebuilt = withRecoveredProfessionalFacts({ ...mp, evidence: [...records.values()], updatedAt: now,
    snapshots: [...mp.snapshots, { id: snapshotId, date: mp.updatedAt, ...snapshotOf(mp, buildModel(mp)) }] });
  const model = buildModel(rebuilt);
  const version = Math.max(0, ...state.reports.filter((r) => r.mindprintId === mp.id).map((r) => r.version)) + 1;
  return { ...state,
    mindprints: state.mindprints.map((m) => m.id === mp.id ? rebuilt : m),
    reports: state.reports.map((r) => r.id === reportId ? { ...r, version, updatedAt: now, overall: model.overall.score, evidenceCount: model.evidenceCount } : r),
  };
}

/** A regenerated local report must not be replaced by an older cloud copy. */
export function mergeReports(remote: ReportVersion[], local: ReportVersion[]): ReportVersion[] {
  const reports = new Map(remote.map((r) => [r.id, r]));
  for (const report of local) {
    const other = reports.get(report.id);
    if (!other || (report.updatedAt ?? report.createdAt) > (other.updatedAt ?? other.createdAt)
      || ((report.updatedAt ?? report.createdAt) === (other.updatedAt ?? other.createdAt) && report.version > other.version)) reports.set(report.id, report);
  }
  return [...reports.values()];
}

export type ReportFormat = "quick" | "full" | "intel";
/** Missing/legacy format always renders the Full Report. */
export const reportFormat = (r: Pick<ReportVersion, "format">): ReportFormat => r.format === "quick" ? "quick" : r.format === "intel" ? "intel" : "full";

/** Append a new report version; never mutates or replaces prior reports or Mindprints. */
export function addReportVersion(state: AppState, input: { id: string; mindprintId: string; format: ReportFormat; now: string; overall: number; evidenceCount: number }): AppState {
  const version = Math.max(0, ...state.reports.filter((r) => r.mindprintId === input.mindprintId).map((r) => r.version)) + 1;
  const report: ReportVersion = { id: input.id, mindprintId: input.mindprintId, version, createdAt: input.now, overall: input.overall, evidenceCount: input.evidenceCount, format: input.format };
  return { ...state, reports: [report, ...state.reports] };
}

export const MINDSET_SECTIONS = [
  ["coreBeliefs", "Core beliefs"], ["mentalModels", "Mental models"], ["valuesHierarchy", "Values hierarchy"], ["vocabulary", "Vocabulary"],
  ["communicationRules", "Communication rules"], ["decisionHeuristics", "Decision heuristics"], ["persuadedBy", "Persuaded by"], ["turnedOffBy", "Turned off by"],
] as const;

/** Quick Report content built only from saved dossier data. */
export function quickReportContent(dossier: import("./dossier").Dossier | undefined) {
  const inferences = (dossier?.inferences ?? []).filter((i) => i && i.claim).map((i) => ({
    ...i, chain: i.chain ?? [], supporting: i.supporting ?? [], contradicting: i.contradicting ?? [],
    probability: typeof i.probability === "number" && Number.isFinite(i.probability) ? i.probability : null,
  }));
  const mindset = MINDSET_SECTIONS.map(([key, label]) => ({ key, label, items: (dossier?.mindset?.[key] ?? []).filter((x) => typeof x === "string" && x.trim()) }))
    .filter((s) => s.items.length);
  return { inferences, mindset };
}
