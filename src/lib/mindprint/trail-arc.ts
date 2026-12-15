/**
 * The Life Arc: a career and event line over time, built only from dated
 * records. Height is recorded activity (roles held at that time plus dated
 * events nearby). It is not a score of success, mood or performance.
 */
import type { Moment, TrailKind } from "./life-trail";
import { palette } from "./life-trail";
import { chartDate, dateLabel, methodLabel } from "./date-reconstruction";
import { statedSpan } from "./trail-dating";

export const ARC_LANES: readonly TrailKind[] = ["Career", "Education", "Work", "Decision", "Life event"];
export type ArcSpan = { id: string; kind: TrailKind; title: string; start: number; end: number; open: boolean; label: string; moment: Moment };
export type ArcKey = { id: string; kind: TrailKind; title: string; t: number; edge: "start" | "end" | "event"; label: string; method: string; moment: Moment };
export type ArcGap = { from: number; to: number; question: string };
export type ArcData = {
  min: number; max: number; peak: number;
  lanes: { kind: TrailKind; color: string; values: number[] }[];
  overall: number[]; times: number[];
  spans: ArcSpan[]; keys: ArcKey[]; gaps: ArcGap[];
  undated: Moment[]; conflicts: Moment[];
};

/** "2016-10" → 2016.75 (the start of October). "2017-09-25" adds the day. */
export function yearValue(v: string): number | null {
  const m = /^((?:19|20)\d{2})(?:-(\d{2}))?(?:-(\d{2}))?/.exec(v);
  if (!m) return null;
  const month = m[2] ? Number(m[2]) - 1 : 0, day = m[3] ? Number(m[3]) - 1 : 0;
  return Number(m[1]) + month / 12 + day / 365;
}
const nowYear = (now: Date) => now.getFullYear() + now.getMonth() / 12 + (now.getDate() - 1) / 365;
const fmt = (t: number) => {
  const y = Math.floor(t), m = Math.min(11, Math.round((t - y) * 12));
  return ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m] + " " + y;
};
export const arcDateText = fmt;

function spanOf(m: Moment, now: number): { start: number; end: number; open: boolean } | null {
  const d = m.dateResolution;
  if (d?.start && d.kind !== "conflict") {
    const start = yearValue(d.start)!;
    const end = d.open ? now : d.end ? yearValue(d.end)! + 1 / 12 : start;
    return end > start ? { start, end, open: !!d.open } : null;
  }
  const p = m.period ? statedSpan(m.period) : undefined;
  if (p) {
    const start = yearValue(p.start)!;
    const end = p.open ? now : p.end ? yearValue(p.end)! + (p.end.length === 4 ? 1 : 1 / 12) : start;
    return end > start ? { start, end, open: !!p.open } : null;
  }
  return null;
}

const ramp = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

export function buildArc(rows: readonly Moment[], now = new Date(), steps = 240): ArcData {
  const today = nowYear(now);
  const spans: ArcSpan[] = [], keys: ArcKey[] = [], undated: Moment[] = [], conflicts: Moment[] = [];
  const points: { kind: TrailKind; t: number }[] = [];
  for (const m of rows) {
    if (m.dateResolution?.kind === "conflict") conflicts.push(m);
    const s = spanOf(m, today);
    const method = m.period || m.date ? "dated in record" : m.dateResolution ? methodLabel[m.dateResolution.kind] : "";
    if (s) {
      spans.push({ id: m.id, kind: m.kind, title: m.title, ...s, label: dateLabel(m), moment: m });
      keys.push({ id: m.id + ":start", kind: m.kind, title: m.title, t: s.start, edge: "start", label: (m.dateResolution?.kind === "role-context" ? "Possible window opens · " : "Started · ") + fmt(s.start), method, moment: m });
      if (!s.open) keys.push({ id: m.id + ":end", kind: m.kind, title: m.title, t: s.end, edge: "end", label: (m.dateResolution?.kind === "role-context" ? "Possible window closes · " : "Ended · ") + fmt(s.end - 1 / 12), method, moment: m });
      continue;
    }
    const t = yearValue(chartDate(m));
    if (t === null) { undated.push(m); continue; }
    points.push({ kind: m.kind, t });
    keys.push({ id: m.id, kind: m.kind, title: m.title, t, edge: "event", label: dateLabel(m), method, moment: m });
  }
  const all = [...spans.flatMap((s) => [s.start, s.end]), ...points.map((p) => p.t)];
  const min = all.length ? Math.floor(Math.min(...all)) : now.getFullYear() - 1;
  const max = all.length ? Math.max(Math.max(...all), today) : today;
  const times = Array.from({ length: steps + 1 }, (_, i) => min + ((max - min) * i) / steps);
  const ease = .3; // years for a role to ramp in or out, so the line flows instead of stepping
  const lanes = ARC_LANES.map((kind) => ({
    kind, color: palette[kind],
    values: times.map((t) =>
      spans.filter((s) => s.kind === kind).reduce((v, s) => v + ramp((t - s.start) / ease + .5) * (s.open ? 1 : ramp((s.end - t) / ease + .5)), 0) +
      points.filter((p) => p.kind === kind).reduce((v, p) => v + Math.exp(-(((t - p.t) / .45) ** 2)), 0)),
  })).filter((l) => l.values.some((v) => v > .01));
  const overall = times.map((_, i) => lanes.reduce((v, l) => v + l.values[i], 0));
  const peak = Math.max(1, ...overall);
  // A stretch with no new dated record is a gap to ask about: three years, or more than five inside a role.
  const marks = [...new Set(keys.map((k) => k.t))].sort((a, b) => a - b);
  const gaps: ArcGap[] = [];
  for (let i = 1; i < marks.length; i++) {
    const from = marks[i - 1], to = marks[i];
    const during = spans.filter((s) => s.start <= from + .01 && s.end >= to - .01).map((s) => s.title);
    // A role that spans the stretch explains a few quiet years; ask only about long ones.
    if (to - from < (during.length ? 5.5 : 3)) continue;
    gaps.push({ from, to, question: "No dated record between " + Math.floor(from) + " and " + Math.floor(to) + "." + (during.length ? " What changed in “" + during[0] + "” in those years?" : " What happened in those years?") });
  }
  keys.sort((a, b) => a.t - b.t || a.title.localeCompare(b.title));
  return { min, max, peak, lanes, overall, times, spans, keys, gaps, undated, conflicts };
}
