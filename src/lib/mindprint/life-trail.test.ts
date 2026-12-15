import { it, expect } from "vitest";
import {
  sampleProfile,
  decisionText,
} from "../../../tests/report-ui/intelligence-view-sample";
import { blankNote, mergeTrailNotes, validTrailDate } from "./trail-notes";
import { buildLifeTrail, lensValue, promptsFor, echoesFor } from "./life-trail";
import {
  hydrateSavedState,
  mergeSavedState,
  reconcileOwnerVault,
} from "./state-persistence";
import type { ProfessionalDecisionCase } from "./decision-evidence-lab";
const mp = sampleProfile;
const note = {
  ...blankNote,
  id: "trail_local1",
  mindprintId: mp.id,
  updatedAt: "2026-01-01",
  date: "2020",
  title: "Moved to a new city",
  event: "Moved to help with a regional expansion.",
  question: "Was the change exciting?",
};
it("only dates verified periods or clear event clauses, never scrape dates", () => {
  const rows = buildLifeTrail(mp);
  expect(rows.find((r) => r.title === "Operations Director")?.date).toBe(
    "2020",
  );
  expect(rows.find((r) => r.title === "Project Manager")?.date).toBe("");
  expect(rows.find((r) => r.detail === decisionText)?.date).toBe("");
  expect(rows.find((r) => r.detail === decisionText)?.reason).toContain(
    "customer feedback",
  );
  expect(JSON.stringify(rows)).not.toMatch(
    /invented an unsupported|incorrect.example/,
  );
  for (const [text, date] of [
    [
      "In 2019, we changed our expansion plan because supply costs increased.",
      "2019",
    ],
    ["We changed our plan because we had a target for 2019.", ""],
    ["We decided to grow in 2019 and opened the office in 2021.", ""],
  ]) {
    const events = buildLifeTrail({
      ...mp,
      sources: [{ ...mp.sources[0], text }],
      evidence: [{ ...mp.evidence[0], rawExcerpt: text }],
    });
    expect(events.find((r) => r.detail === text)?.date).toBe(date);
  }
});
it("does not convert date metadata or hypotheses into feelings or causal links", () => {
  expect(validTrailDate("2025-02-29")).toBe(false);
  expect(validTrailDate("2024-02-29")).toBe(true);
  const rows = buildLifeTrail(mp, [note]);
  const choice = rows.find((r) => r.detail === decisionText)!;
  expect(choice.prior).toBeUndefined();
  expect(choice.note).toBeUndefined();
  expect(
    echoesFor(rows, choice, mp.subject.name).some((x) => x.m.id === note.id),
  ).toBe(true);
  expect(promptsFor(choice, rows[0]).join(" ")).toContain(
    "Were those events connected?",
  );
  expect(
    buildLifeTrail({ ...mp, id: "different" }, [note]).map((r) => r.title),
  ).not.toContain(note.title);
});
it("attaches annotations to the original description even after a new scan reorders jobs", () => {
  const old = buildLifeTrail(mp).find((r) => r.title === "Project Manager")!;
  const n = {
    ...note,
    target: old.id,
    link: "trail_other",
    date: "2012",
    reported: true,
    connection: "Check this",
  };
  const next = buildLifeTrail(
    {
      ...mp,
      dossier: { ...mp.dossier!, career: [...mp.dossier!.career].reverse() },
    },
    [n],
  );
  const job = next.find((r) => r.title === "Project Manager")!;
  expect(job.date).toBe("2012");
  expect(job.note?.reported).toBe(false);
  expect(job.prior).toBeUndefined();
  expect(
    next.find((r) => r.title === "Operations Director")?.note,
  ).toBeUndefined();
});
it("connects an explicit decision case and separates a possible link", () => {
  const c = {
    id: "case_1",
    title: "Adjusted plan",
    decision: "Changed service area",
    date: "2022-05-03",
    reason: "Customer request",
    alternatives: "Wait",
    outcome: "New schedule",
    evidenceUrl: "javascript:alert(1)",
  } as ProfessionalDecisionCase;
  const profile = { ...mp, decisionCases: [c] };
  const n = {
    ...note,
    id: "trail_context",
    target: "case_" + c.id,
    link: note.id,
    connection: "Could the move have changed the service area?",
  };
  const m = buildLifeTrail(profile, [n, note]).find(
    (r) => r.title === "Adjusted plan",
  )!;
  expect(m.prior).toBe(note.id);
  expect(m.reason).toBe("Customer request");
  expect(m.date).toBe(c.date);
  expect(m.url).toBeFalsy();
  expect(m.note!.reported).toBe(false);
});
it("limits private data, retains removals and isolates owners during vault reconciliation", () => {
  const invalid = { ...note, id: "trail_bad", title: [] };
  const deleted = { ...note, deleted: true, updatedAt: "2026-01-02" };
  const local = hydrateSavedState({
    mindprints: [mp],
    trailNotes: [null, invalid, note, { ...note, mindprintId: "someone_else" }],
  });
  expect(local.trailNotes).toHaveLength(1);
  const remote = { mindprints: [mp], trailNotes: [deleted] };
  const merged = mergeSavedState(remote, local);
  expect(merged.trailNotes?.[0].deleted).toBe(true);
  expect(JSON.stringify(merged.trailNotes)).not.toContain(note.event);
  expect(mergeTrailNotes([deleted], [note])[0].deleted).toBe(true);
  expect(
    reconcileOwnerVault({ mindprints: [mp] }, local, "alice", "bob").trailNotes,
  ).toHaveLength(0);
  expect(JSON.stringify(local.mindprints)).not.toContain(note.question);
});
it("does not display a suggested feeling in the reported feeling layer", () => {
  const r = buildLifeTrail(mp, [note]).find((m) => m.id === note.id)!;
  expect(lensValue(r, "Feelings")).toBe("");
  expect(lensValue(r, "Questions")).toBe(note.question);
});
