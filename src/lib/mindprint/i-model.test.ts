import { it, expect } from "vitest";
import { buildIModel } from "./i-model";
import { blankNote } from "./trail-notes";
import {
  sampleProfile as person,
  decisionText,
} from "../../../tests/report-ui/intelligence-view-sample";
import type { Mindprint, AppState } from "./types";
const at = "2026-12-15T12:00:00Z";
const note = {
  ...blankNote,
  id: "trail_first",
  mindprintId: person.id,
  updatedAt: at,
  date: "2024",
  title: "Private event",
  event: "A first conversation",
  feeling: "Was it reassuring?",
};
const source = {
  ...person.sources[0],
  id: "extra",
  name: "Session",
  type: "meeting_notes" as const,
  text: "Private session about the new work schedule.",
};
const mp: Mindprint = {
  ...person,
  subject: { ...person.subject, photoUrl: "data:image/png;base64,NEVEREXPORT" },
  sources: [
    ...person.sources,
    source,
    {
      ...source,
      type: "linkedin_manual",
      id: "src_owner_observations",
      text: "Private observation",
    },
  ],
  aboutMe: "Other user biography",
};
const context = {
  trailNotes: [
    note,
    { ...note, id: "trail_erased", title: "Erased note", deleted: true },
    { ...note, mindprintId: "second", title: "Another person" },
  ],
  notes: [
    { mindprintId: mp.id, text: "Personal reminder", createdAt: at },
    { mindprintId: "second", text: "Unrelated reminder" },
  ],
  shares: [{ token: "HiddenAccessToken" }],
  settings: { userName: "WorkspaceAccount" },
} as AppState;
it("creates a self-contained, attributed chat file with no private context by default", () => {
  const clean = JSON.stringify(mp);
  const { data, file, filename } = buildIModel(
    mp,
    context,
    { self: true, extra: "Please use a short answer." },
    at,
  );
  expect(file).toContain(decisionText);
  expect(file).toContain("Please use a short answer.");
  expect(file).toContain("Address them directly");
  expect(file).not.toMatch(
    /Private |Personal reminder|Unrelated reminder|Another person|incorrect.example|unsupported|NEVEREXPORT|HiddenAccessToken|Other user biography|WorkspaceAccount/,
  );
  expect(data.evidence.every((e) => data.sources.some((s) => s.ref === e.source))).toBe(true);
  expect(filename).toBe("I-Model-Taylor-Example-2026-12-15.txt");
  expect(JSON.stringify(mp)).toBe(clean);
});
it("keeps exact source bodies in JSON and separates private interpretations from reported feelings", () => {
  const safe = buildIModel(mp, context, { archive: true }, at);
  expect(safe.file).not.toMatch(
    /Private |Personal reminder|Unrelated reminder|Another person|incorrect.example|unsupported|NEVEREXPORT|HiddenAccessToken/,
  );
  const { file } = buildIModel(mp, context, { privateContext: true, archive: true }, at);
  const data = JSON.parse(file);
  expect(data.schema).toBe("mindprint.i-model/v1");
  expect(data.archive.sources.map((r: { text: string }) => r.text)).toEqual(
    mp.sources.map((s) => s.text),
  );
  expect(data.privateRecords.trail).toHaveLength(1);
  expect(data.privateRecords.trail[0].possibleInterpretation).toBe(note.feeling);
  expect(data.privateRecords.trail[0].reportedFeeling).toBeUndefined();
  expect(file).toContain("Personal reminder");
  expect(file).not.toMatch(
    /Another person|Unrelated reminder|Erased note|NEVEREXPORT|HiddenAccessToken|WorkspaceAccount|Other user biography/,
  );
});
it("preserves non-ASCII names, omits URL credentials and never fills a sparse profile with guesses", () => {
  const sparse = {
    ...mp,
    subject: {
      ...mp.subject,
      name: "Zoë 山田",
      linkedinUrl: "https://user:token@example.com/",
      role: "Role not provided",
    },
    sources: [],
    evidence: [],
  };
  const { data, file, filename } = buildIModel(sparse);
  expect(filename).toContain("Zoë-山田");
  expect(file).not.toMatch(/user:token|Role not provided|Example decision/);
  expect(data.lifeTrail).toEqual([]);
  expect(data.hypotheses).toEqual([]);
  expect(file).toContain("No attributable passages");
  expect(file).toContain("another person");
});
it("recovers traceable older passages and supplies evidence IDs for working hypotheses", () => {
  const text =
    "I decided to change our production plan because our customer feedback showed a backlog.";
  const profile = { ...mp, sources: [{ ...mp.sources[0], text, url: "" }], evidence: [] };
  const { data } = buildIModel(profile);
  expect(data.evidence.map((e) => e.passage)).toContain(text);
  const readings = buildIModel({
    ...mp,
    evidence: [{ ...mp.evidence[0], signals: ["think.strategic", "trust.evidence"] }],
  }).data;
  expect(readings.hypotheses.find((h) => h.lens === "Thinking")?.supporting).toContain("E1");
});
it("redacts contact details in full archive exports while keeping line breaks", () => {
  const body = "Line one: reach me at jane.doe@example.com\nCall +1 (317) 555-0199 after 5pm.";
  const profile = {
    ...mp,
    sources: [{ ...mp.sources[0], text: body + "\n" + mp.sources[0].text }],
    evidence: mp.evidence.map((e) => ({ ...e, rawExcerpt: e.rawExcerpt + " Contact jane.doe@example.com" })),
  };
  const { data, file } = buildIModel(profile, {}, { archive: true }, at);
  expect(file).not.toMatch(/jane\.doe@example\.com|555-0199/);
  const text = data.archive!.sources[0].text as string;
  expect(text).toContain("[email removed]");
  expect(text).toContain("[phone removed]");
  expect(text.split("\n").length).toBeGreaterThan(2);
  expect(data.archive!.evidence.every((e) => !String(e.rawExcerpt).includes("@example.com"))).toBe(true);
});
it("withholds private trail notes on sensitive topics unless the I Model describes the user", () => {
  const sensitive = {
    ...note,
    id: "trail_sensitive",
    title: "Hard year",
    event: "Her husband was in the hospital for surgery",
  };
  const ctx = { ...context, trailNotes: [note, sensitive] };
  const other = buildIModel(mp, ctx, { privateContext: true }, at);
  expect(other.withheld).toBe(1);
  expect(other.file).not.toMatch(/hospital|surgery|Hard year/);
  expect(other.data.privateRecords?.trail.map((n) => n.id)).toEqual(["trail_first"]);
  expect(JSON.stringify(other.data.lifeTrail)).not.toContain("Hard year");
  const self = buildIModel(mp, ctx, { privateContext: true, self: true }, at);
  expect(self.withheld).toBe(0);
  expect(self.file).toContain("Hard year");
  expect(JSON.stringify(self.data)).not.toContain('"sensitive"');
});
