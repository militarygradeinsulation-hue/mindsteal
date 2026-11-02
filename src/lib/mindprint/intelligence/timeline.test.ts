import { describe, expect, it } from "vitest";
import type { Mindprint, ScanSnapshot } from "../types";
import { detectTransitions, MIN_SHIFT, reconstructTimeline } from "./timeline";

let n = 0;
const snap = (overrides: Partial<ScanSnapshot>): ScanSnapshot => {
  n += 1;
  return {
    id: `snap${n}`,
    date: "2026-01-01",
    headline: "Headline",
    role: "Role",
    company: "Company",
    topics: [],
    overall: 50,
    evidenceCount: 10,
    spectrum: {},
    language: {},
    ...overrides,
  };
};
const mindprintWith = (snapshots: ScanSnapshot[]): Mindprint => ({
  id: "mp1",
  subject: { name: "Subject", headline: "h", role: "r", company: "c" },
  goal: "Understand",
  depth: "Deep Scan",
  sources: [],
  evidence: [],
  createdAt: "2026-01-01",
  updatedAt: "2026-01-01",
  demo: false,
  favorite: false,
  pinned: false,
  tags: [],
  stakeholderRole: "Unassigned",
  snapshots,
  crmStatus: "not_synced",
});

describe("reconstructTimeline", () => {
  it("orders snapshots chronologically regardless of input order", () => {
    const later = snap({ date: "2026-06-01" });
    const earlier = snap({ date: "2026-01-01" });
    const timeline = reconstructTimeline(mindprintWith([later, earlier]));
    expect(timeline.map((t) => t.snapshotId)).toEqual([earlier.id, later.id]);
  });
});

describe("detectTransitions", () => {
  it("reports nothing when role and company are unchanged", () => {
    const a = snap({ date: "2026-01-01", role: "Engineer", company: "Acme" });
    const b = snap({
      date: "2026-06-01",
      role: "Engineer",
      company: "Acme",
      spectrum: { directness: 90 },
    });
    const timeline = reconstructTimeline(mindprintWith([a, b]));
    expect(detectTransitions(timeline)).toEqual([]);
  });

  it("flags a role change with a large spectrum shift as coincidence, not causation", () => {
    const a = snap({
      date: "2026-01-01",
      role: "Engineer",
      company: "Acme",
      spectrum: { directness: 30 },
    });
    const b = snap({
      date: "2026-06-01",
      role: "Manager",
      company: "Acme",
      spectrum: { directness: 70 },
    });
    const timeline = reconstructTimeline(mindprintWith([a, b]));
    const [transition] = detectTransitions(timeline);
    expect(transition.roleChanged).toBe(true);
    expect(transition.companyChanged).toBe(false);
    expect(transition.isCausalClaim).toBe(false);
    expect(transition.spectrumShifts).toEqual([{ key: "directness", delta: 40 }]);
    expect(transition.note).toMatch(/coincides.*not evidence/i);
  });

  it("ignores spectrum movement smaller than the minimum shift threshold", () => {
    const a = snap({
      date: "2026-01-01",
      role: "Engineer",
      company: "Acme",
      spectrum: { directness: 50 },
    });
    const b = snap({
      date: "2026-06-01",
      role: "Director",
      company: "Acme",
      spectrum: { directness: 50 + MIN_SHIFT - 1 },
    });
    const timeline = reconstructTimeline(mindprintWith([a, b]));
    expect(detectTransitions(timeline)[0].spectrumShifts).toEqual([]);
  });

  it("flags a company change even without any spectrum data", () => {
    const a = snap({ date: "2026-01-01", role: "Engineer", company: "Acme" });
    const b = snap({ date: "2026-06-01", role: "Engineer", company: "Globex" });
    const timeline = reconstructTimeline(mindprintWith([a, b]));
    const [transition] = detectTransitions(timeline);
    expect(transition.companyChanged).toBe(true);
    expect(transition.note).toMatch(/no spectrum shift/i);
  });
});
