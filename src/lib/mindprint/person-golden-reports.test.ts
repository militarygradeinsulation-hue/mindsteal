import { describe, expect, it } from "vitest";
import { SEED_STATE } from "./seed";
import { hydrateSavedState, mergeSavedState } from "./state-persistence";
import { attachGoldenReportToPerson, getPersonGoldenReportLinks } from "./person-golden-reports";
import type { AppState, Mindprint, CompanyGoldenReport, CompanyWorkspace } from "./types";

const person = (id: string, company = "Company not provided"): Mindprint => ({
  id,
  subject: { name: "Example Person", role: "Role not provided", company, headline: "" },
  goal: "Understand", depth: "Quick Scan", sources: [], evidence: [],
  demo: false, favorite: false, pinned: false, tags: [],
  createdAt: "2026-11-01", updatedAt: "2026-11-01", stakeholderRole: "Unassigned",
  snapshots: [], crmStatus: "not_synced",
});
const draft = {
  title: "Golden Report",
  executiveSummary: "Measured handoff delays appear in this uploaded business review.",
  findings: [{ title: "Delayed Handoffs", summary: "The report describes delayed service handoffs.", verified: false, evidence: [], recommendations: [] }],
  leaks: [],
};
const base = (): AppState => ({
  ...SEED_STATE, mindprints: [person("p1"), person("p2")], companyWorkspaces: [],
});

describe("Golden Reports attached directly to a person", () => {
  it("imports to a profile with no company and never creates a fake company workspace", () => {
    const initial = base();
    const saved = attachGoldenReportToPerson(initial, "p1", draft, "report.pdf", "pdf", "2026-11-16T20:00:00Z", () => "gr1");
    expect(saved.companyWorkspaces).toEqual([]);
    expect(saved.mindprints[0].subject.company).toBe("Company not provided");
    expect(saved.mindprints[0].attachedGoldenReports).toMatchObject([
      { id: "gr1", fileName: "report.pdf", format: "pdf", matchedMindprintIds: ["p1"], version: 1 },
    ]);
    expect(saved.mindprints[0].goldenReportIds).toEqual(["gr1"]);
    expect(saved.mindprints[1].attachedGoldenReports).toBeUndefined();
    expect(initial.mindprints[0].attachedGoldenReports).toBeUndefined();
    const hydrated = hydrateSavedState(JSON.parse(JSON.stringify(saved)));
    expect(hydrated.mindprints[0].attachedGoldenReports?.[0].id).toBe("gr1");
    const roundTrip = mergeSavedState(hydrated, base());
    expect(roundTrip.mindprints[0].attachedGoldenReports?.[0].id).toBe("gr1");
  });

  it("keeps uploads linked to the right person, increments versions and retains optional company data from the file", () => {
    const first = attachGoldenReportToPerson(base(), "p1", { ...draft, companyName: "Company in the PDF" },
      "report.pdf", "pdf", "2026-11-16T20:00:00Z", () => "gr1");
    const second = attachGoldenReportToPerson(first, "p1", draft,
      "report.pdf", "pdf", "2026-11-16T20:01:00Z", () => "gr2");
    const links = getPersonGoldenReportLinks(second.mindprints[0], second.companyWorkspaces);
    expect(links.map(x => x.report.version)).toEqual([1, 2]);
    expect(links[0].report.companyName).toBe("Company in the PDF");
    expect(links[1].report.companyName).toBeUndefined();
    expect(links.every(x => x.workspaceName === undefined)).toBe(true);
    expect(getPersonGoldenReportLinks(second.mindprints[1], second.companyWorkspaces)).toEqual([]);
  });

  it("continues to display legacy company reports alongside direct uploads without duplicates", () => {
    const first = attachGoldenReportToPerson(base(), "p1", draft, "manual.txt",
      "txt", "2026-11-16T20:00:00Z", () => "manual");
    const oldReport: CompanyGoldenReport = {
      ...draft, id: "legacy", fileName: "legacy.json", format: "json", version: 1,
      uploadedAt: "2026-11-10", companyName: "Legacy Company", matchedMindprintIds: ["p1"],
    };
    const workspace: CompanyWorkspace = {
      id: "workspace", name: "Legacy Company", members: [], actions: [],
      createdAt: "2026-11-10", updatedAt: "2026-11-10",
      goldenReports: [oldReport, first.mindprints[0].attachedGoldenReports![0]],
    };
    const links = getPersonGoldenReportLinks(first.mindprints[0], [workspace]);
    expect(links.map(x => x.report.id)).toEqual(["manual", "legacy"]);
    expect(links[1].workspaceName).toBe("Legacy Company");
  });

  it("keeps independent uploads from two devices when the same profile merges", () => {
    const remote = attachGoldenReportToPerson(base(), "p1", draft, "first.pdf",
      "pdf", "2026-11-16T20:00:00Z", () => "remote");
    const local = attachGoldenReportToPerson(base(), "p1", draft, "second.pdf",
      "pdf", "2026-11-16T20:00:01Z", () => "local");
    const merged = mergeSavedState(remote, local);
    expect(merged.mindprints[0].attachedGoldenReports?.map(report => report.id).sort()).toEqual(["local", "remote"]);
    expect(merged.mindprints[0].goldenReportIds?.sort()).toEqual(["local", "remote"]);
  });

  it("does not import into a deleted or missing Mindprint", () => {
    const original = base();
    expect(attachGoldenReportToPerson(original, "missing", draft, "file.md", "md",
      "2026-11-16T20:00:00Z", () => "new")).toBe(original);
  });
});
