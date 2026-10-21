import type { AppState, EvidenceRecord, ReportVersion } from "./types";
import { extractEvidence } from "./extract";
import { buildModel, snapshotOf } from "./model";

/** Rebuild a saved report atomically; the report's URL and source material survive. */
export function regenerateReport(state: AppState, reportId: string, now: string, snapshotId: string): AppState {
  const report = state.reports.find((r) => r.id === reportId);
  if (!report) throw new Error("This report no longer exists. Return to Reports and try again.");
  const mp = state.mindprints.find((m) => m.id === report.mindprintId);
  if (!mp) throw new Error("This report's Mindprint is missing. Restore the Mindprint before regenerating.");
  const records = new Map<string, EvidenceRecord>();
  for (const e of [...mp.evidence, ...extractEvidence(mp.sources.filter((s) => s.observationType !== "inferred" && s.type !== "enrichment"))]) {
    const key = `${e.sourceId}:${e.rawExcerpt.trim()}`;
    const previous = records.get(key);
    records.set(key, previous ? { ...previous, signals: [...new Set([...previous.signals, ...e.signals])] } : e);
  }
  const rebuilt = { ...mp, evidence: [...records.values()], updatedAt: now,
    snapshots: [...mp.snapshots, { id: snapshotId, date: mp.updatedAt, ...snapshotOf(mp, buildModel(mp)) }] };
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
