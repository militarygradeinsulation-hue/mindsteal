/**
 * Behavioral Timeline Reconstruction.
 *
 * Mindprint.snapshots already records a dated role/company/spectrum reading at each scan.
 * This module orders those readings and flags where a professional change (new role or
 * company) sits next to a shift in spectrum position. It only ever reports coincidence —
 * never that the change caused the shift — matching the rest of the codebase's refusal to
 * assert causation without a validated outcome.
 */
import type { Mindprint, ScanSnapshot } from "../types";

export interface TimelineEntry {
  snapshotId: string;
  date: string;
  headline: string;
  role: string;
  company: string;
  overall: number;
  spectrum: Record<string, number>;
}

export interface SpectrumShift {
  key: string;
  delta: number;
}

export interface TimelineTransition {
  fromSnapshotId: string;
  toSnapshotId: string;
  fromDate: string;
  toDate: string;
  roleChanged: boolean;
  companyChanged: boolean;
  spectrumShifts: SpectrumShift[];
  isCausalClaim: false;
  note: string;
}

/** Shifts smaller than this many spectrum points are treated as noise, not a detected change. */
export const MIN_SHIFT = 10;

/** Chronological order only; never infers a reading that was not saved. */
export function reconstructTimeline(mp: Mindprint): TimelineEntry[] {
  return [...mp.snapshots]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((s: ScanSnapshot) => ({
      snapshotId: s.id,
      date: s.date,
      headline: s.headline,
      role: s.role,
      company: s.company,
      overall: s.overall,
      spectrum: s.spectrum,
    }));
}

function spectrumShifts(from: Record<string, number>, to: Record<string, number>): SpectrumShift[] {
  const keys = Object.keys(from).filter((k) => k in to);
  return keys
    .map((key) => ({ key, delta: Math.round((to[key] - from[key]) * 10) / 10 }))
    .filter((s) => Math.abs(s.delta) >= MIN_SHIFT)
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
}

/** Only reports transitions where a role or company change is on record; silence otherwise. */
export function detectTransitions(timeline: TimelineEntry[]): TimelineTransition[] {
  const transitions: TimelineTransition[] = [];
  for (let i = 1; i < timeline.length; i++) {
    const from = timeline[i - 1];
    const to = timeline[i];
    const roleChanged = from.role !== to.role;
    const companyChanged = from.company !== to.company;
    if (!roleChanged && !companyChanged) continue;
    const shifts = spectrumShifts(from.spectrum, to.spectrum);
    transitions.push({
      fromSnapshotId: from.snapshotId,
      toSnapshotId: to.snapshotId,
      fromDate: from.date,
      toDate: to.date,
      roleChanged,
      companyChanged,
      spectrumShifts: shifts,
      isCausalClaim: false,
      note: shifts.length
        ? `A ${[roleChanged && "role", companyChanged && "company"].filter(Boolean).join(" and ")} change coincides with a shift in ${shifts.length} spectrum dimension(s). This is a timing coincidence, not evidence the change caused the shift.`
        : `A ${[roleChanged && "role", companyChanged && "company"].filter(Boolean).join(" and ")} change is on record with no spectrum shift large enough to flag.`,
    });
  }
  return transitions;
}
