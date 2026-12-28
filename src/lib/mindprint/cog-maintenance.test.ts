import { describe, expect, it } from "vitest";
import { cogDue, cogReport, cogReviewed, cogRuns, reviewCogIssue, runCogMaintenance } from "./cog-maintenance";
import { SEED_STATE } from "./seed";
import type { AppState, EvidenceRecord, Mindprint, SourceDocument } from "./types";
const NOW = "2026-12-28T12:00:00Z";
const text = "We measured project delivery outcomes and used performance metrics to improve operations.";
const source = (id: string, body = text, extra: Partial<SourceDocument> = {}): SourceDocument => ({
  id, name: "Professional source " + id, url: "https://example.org/" + id, text: body,
  type: "website", observationType: "observed", date: "2026-12-01", reliability: .8, ...extra,
});
const record = (s: SourceDocument, excerpt = s.text, id = "ev-" + s.id): EvidenceRecord => ({
  id, sourceId: s.id, sourceType: s.type, sourceName: s.name, sourceUrl: s.url,
  rawExcerpt: excerpt, date: s.date, normalizedSignal:"Execution", signals:["exec.focus", "think.operational"],
  category:"execution", weight:1, recencyWeight:1, sourceReliability:.8, confidence:70, observationType:"observed",
});
const profile = (sources: SourceDocument[], evidence: EvidenceRecord[] = [], id = "p"): Mindprint => ({
  id, demo:false, subject:{name:"Example Person", role:"Engineer", company:"Example Company", headline:"", linkedinUrl:"https://www.linkedin.com/in/example-person"},
  sources, evidence, updatedAt:"2026-12-01T00:00:00Z", createdAt:"2026-12-01T00:00:00Z",
} as Mindprint);
const state = (...profiles: Mindprint[]): AppState => ({ ...SEED_STATE, mindprints:profiles, audit:[] });
describe("COG vault maintenance", () => {
  it("flags missing and unbound sources, invalid quotations, duplicate excerpts and old captures", () => {
    const good = source("g", text, {date:"2025-01-01"}), missing=source("missing"), wrong=source("wrong", text, {url:"https://www.linkedin.com/in/other-person"});
    const p=profile([good,wrong],[record(good), record(good,text,"duplicate"), record(good,"This false quotation is absent from the source.","false"), record(missing),record(wrong)]);
    const r=cogReport(p,NOW);
    expect(r.metrics.verified).toBe(1);
    expect(r.issues.map(i=>i.kind)).toEqual(expect.arrayContaining(["missing-source","identity","quote","duplicate","stale"]));
    expect(p.evidence).toHaveLength(5);
  });
  it("learns by adding only verified observed excerpts and leaves original evidence and other profiles intact", () => {
    const good=source("g"), note=source("notes","I measured how the team delivered a project.",{observationType:"user_provided",type:"meeting_notes"});
    const original=record(good,"The quote was fabricated.","broken");
    const p=profile([good,note],[original]), other=profile([source("other")],[],"other");
    const before=state(p,other);
    const next=runCogMaintenance(before,"p",NOW,"automatic");
    expect(next.mindprints[0]!.evidence[0]).toBe(original);
    expect(next.mindprints[0]!.evidence.some(e=>e.sourceId==="g" && e.rawExcerpt.includes("performance metrics"))).toBe(true);
    expect(next.mindprints[0]!.evidence.some(e=>e.sourceId==="notes")).toBe(false);
    expect(next.mindprints[1]).toBe(other);
    expect(cogRuns(next.audit,"p")[0]!.cog.added).toBeGreaterThan(0);
    expect(cogDue(next.mindprints[0]!,next.audit,NOW)).toBe(false);
    expect(runCogMaintenance(next,"p",NOW,"automatic")).toBe(next);
  });
  it("rechecks after source content changes and on routine cadence", () => {
    const p=profile([source("g")]); const after=runCogMaintenance(state(p),"p",NOW,"automatic");
    const current=after.mindprints[0]!;
    const edited={...current,sources:[source("g",text+" We tested a new delivery schedule for customers.")]};
    expect(cogDue(edited,after.audit,NOW)).toBe(true);
    expect(cogDue(current,after.audit,"2027-01-05T12:00:00Z")).toBe(true);
  });
  it("requires three distinct canonical documents for a consolidated textual topic", () => {
    const a=source("a", "We delivered operational improvements using a detailed plan for customers.");
    const b=source("b", "Execution of the delivery schedule required more coordination across departments.");
    const c=source("c", "The team delivered the project and monitored the operational handoff.");
    const p=profile([a,b,c],[record(a),record(b),record(c)]);
    expect(cogReport(p,NOW).patterns.find(x=>x.signal==="exec.focus")?.documents).toBe(3);
    const repeat={...c,url:a.url};
    expect(cogReport(profile([a,b,repeat],[record(a),record(b),record(repeat)]),NOW).patterns.find(x=>x.signal==="exec.focus")).toBeUndefined();
  });
  it("acknowledges and reopens issues without changing the source or marking a claim as true", () => {
    const a=source("a"), p=profile([a],[record(a,"Fabricated text is not present in the source record.")]);
    const before=state(p,profile([],[],"other")), issue=cogReport(p,NOW).issues.find(x=>x.kind==="quote")!;
    expect(reviewCogIssue(before,"other",issue.id,true,NOW)).toBe(before);
    const reviewed=reviewCogIssue(before,"p",issue.id,true,NOW);
    expect(reviewed.mindprints).toBe(before.mindprints);
    expect(cogReviewed(reviewed.audit,"p").get(issue.id)).toBe(true);
    const reopened=reviewCogIssue(reviewed,"p",issue.id,false,"2026-12-28T12:01:00Z");
    expect(cogReviewed(reopened.audit,"p").get(issue.id)).toBe(false);
    expect(reopened.mindprints).toBe(before.mindprints);
  });
  it("does not modify demo profiles and will not treat a conflicting flag as resolved", () => {
    const a=source("a"), p=profile([a],[{...record(a),conflictCount:2}]);
    expect(cogReport(p,NOW).issues.some(x=>x.kind==="conflict")).toBe(true);
    const demo={...p,demo:true}, before=state(demo);
    expect(runCogMaintenance(before,"p",NOW,"manual")).toBe(before);
  });
});
