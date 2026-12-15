import { mergedTrailDecisions, notesForVaultSave } from "./trail-notes";
import { encodeVault, decodeVault, validateVaultPayload } from "./vault-transport";
import { buildResume } from "./profile-resume";
import { buildIntelligenceScene } from "./intelligence-view";
import { describe, it, expect } from "vitest";
import { sampleProfile, decisionText } from "../../../tests/report-ui/intelligence-view-sample";
import { blankNote, mergeTrailNotes, sensitiveTopics, validTrailDate } from "./trail-notes";
import { buildLifeTrail, lensValue, promptsFor, echoesFor } from "./life-trail";
import { hydrateSavedState, mergeSavedState, reconcileOwnerVault } from "./state-persistence";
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
  expect(rows.find((r) => r.title === "Operations Director")?.date).toBe("2020");
  expect(rows.find((r) => r.title === "Project Manager")?.date).toBe("");
  expect(rows.find((r) => r.detail === decisionText)?.date).toBe("");
  expect(rows.find((r) => r.detail === decisionText)?.reason).toContain("customer feedback");
  expect(JSON.stringify(rows)).not.toMatch(/invented an unsupported|incorrect.example/);
  for (const [text, date] of [
    ["In 2019, we changed our expansion plan because supply costs increased.", "2019"],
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
  expect(echoesFor(rows, choice, mp.subject.name).some((x) => x.m.id === note.id)).toBe(true);
  expect(promptsFor(choice, rows[0]).join(" ")).toContain("Were those events connected?");
  expect(buildLifeTrail({ ...mp, id: "different" }, [note]).map((r) => r.title)).not.toContain(
    note.title,
  );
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
  expect(next.find((r) => r.title === "Operations Director")?.note).toBeUndefined();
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
  const m = buildLifeTrail(profile, [n, note]).find((r) => r.title === "Adjusted plan")!;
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
  expect(reconcileOwnerVault({ mindprints: [mp] }, local, "alice", "bob").trailNotes).toHaveLength(
    0,
  );
  expect(JSON.stringify(local.mindprints)).not.toContain(note.question);
});
it("does not display a suggested feeling in the reported feeling layer", () => {
  const r = buildLifeTrail(mp, [note]).find((m) => m.id === note.id)!;
  expect(lensValue(r, "Feelings")).toBe("");
  expect(lensValue(r, "Questions")).toBe(note.question);
});

it("keeps URL-less pasted experience and education consistent across views", () => {
  const text = [
    "Taylor Example",
    "Experience",
    "Operations Director at Example Works | 2020 - 2025",
    "Project Manager at River Studio | 2015 - 2019",
    "Education",
    "Lakeview University",
    "BA Design",
    "Skills",
    "Planning",
  ].join("\n");
  const src = { ...mp.sources[0], text, url: "", date: "2026-12-15" };
  const person = { ...mp, sources: [src, { ...src, id: "copy" }], evidence: [] };
  const history = buildIntelligenceScene(person, []).records.filter((r) => r.layer === "history");
  expect(history).toHaveLength(3);
  expect(
    history.every(
      (r) => r.provenance === "user-supplied" && r.sourceKey === "saved:" + src.id && !r.url,
    ),
  ).toBe(true);
  const trail = buildLifeTrail(person);
  expect(trail.map((r) => [r.kind, r.title, r.date])).toEqual([
    ["Career", "Project Manager", "2015"],
    ["Career", "Operations Director", "2020"],
    ["Education", "Lakeview University", ""],
  ]);
  const resume = buildResume(person).text;
  expect(resume.split("PROFESSIONAL EXPERIENCE")[1].match(/River Studio/g)).toHaveLength(1);
  expect(resume.match(/Lakeview University/g)).toHaveLength(1);
  for (const source of [
    { ...src, type: "meeting_notes" as const },
    { ...src, id: "src_owner_observations" },
    { ...src, observationType: "inferred" as const },
  ]) {
    expect(buildLifeTrail({ ...person, sources: [source] })).toEqual([]);
  }
});

it("protects private notes from stale vault snapshots without restoring deletions", () => {
  const older = { ...note, updatedAt: "2025-01-01", title: "Outdated" };
  for (const snapshot of [undefined, [], [older]]) {
    expect(notesForVaultSave([mp], [note], snapshot)).toEqual(mergeTrailNotes([note]));
  }
  const deleted = notesForVaultSave([mp], [note], [{ ...note, deleted: true }]);
  const saved = notesForVaultSave([mp], deleted, [note]);
  expect(saved[0].deleted).toBe(true);
  expect(JSON.stringify(saved)).not.toContain(note.question);
  expect(notesForVaultSave([], [note], [older])).toEqual([]);
  expect(notesForVaultSave([{ ...mp, demo: true }], [note], [older])).toEqual([]);
});

it("round trips a compressed pre-trail workspace without changing existing records", async () => {
  const old = {
    mindprints: [
      {
        ...mp,
        sources: [
          ...mp.sources,
          { ...mp.sources[0], id: "long", text: "Long profile. ".repeat(41000) },
        ],
      },
    ],
    folders: ["Operations"],
    notes: [{ id: "n", mindprintId: mp.id, text: "Keep this" }],
    reports: [{ id: "r", mindprintId: mp.id, title: "Existing report" }],
    audit: [{ at: "2025-04-02", action: "Saved" }],
    linkedinDrafts: [{ id: "d", mindprintId: mp.id, text: "Existing draft" }],
  };
  const before = hydrateSavedState(old);
  expect(before).toMatchObject(old);
  const combined = mergeSavedState(old, { ...before, trailNotes: [note] });
  const wire = await encodeVault(combined);
  expect(wire.gzip).toBeTruthy();
  const after = hydrateSavedState(await decodeVault(validateVaultPayload(wire)));
  expect(after.trailNotes).toEqual(mergeTrailNotes([note]));
  expect({ ...after, trailNotes: [] }).toEqual(before);
});

it("keeps the Decision Lab target of a private annotation when combining profiles", () => {
  const choice = {
    id: "case_alt",
    title: "A decision",
    date: "2024",
    decision: "Changed vendors",
  } as ProfessionalDecisionCase;
  const other = { ...mp, id: "duplicate", decisionCases: [choice] };
  const cases = mergedTrailDecisions([mp, other]);
  const annotation = { ...note, target: "case_" + choice.id };
  const rows = buildLifeTrail({ ...mp, decisionCases: cases! }, [annotation]);
  expect(rows.find((r) => r.id === annotation.target)?.note?.question).toBe(note.question);
  expect(
    mergedTrailDecisions([
      other,
      { decisionCases: [{ ...choice, decision: "Different decision" }] },
    ]),
  ).toBeNull();
});

describe("sensitiveTopics", () => {
  it("flags special-category details and ignores ordinary professional events", () => {
    expect(sensitiveTopics({ event: "Took leave after a cancer diagnosis" })).toEqual(["health"]);
    expect(sensitiveTopics({ event: "Her husband started a new job", feeling: "She went through a divorce" })).toEqual([
      "family or relationships",
    ]);
    expect(sensitiveTopics({ event: "Her father passed away" })).toContain("bereavement");
    expect(sensitiveTopics({ reason: "She voted for the incumbent in the election" })).toEqual(["politics"]);
    expect(sensitiveTopics({ title: "Opened a second office", event: "Moved the parent company to Ohio and promoted Jason Carson" })).toEqual([]);
    expect(sensitiveTopics({ title: "Promotion", event: "Became VP Operations and rebuilt the dock schedule" })).toEqual([]);
  });
});
