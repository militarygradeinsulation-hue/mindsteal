import { describe, expect, it } from "vitest";
import { hydrateSavedState, mergeSavedState, reconcileOwnerVault } from "./state-persistence";
import { SEED_STATE } from "./seed";
import { deriveCompany } from "./company";
import { nextGoldenVersion, normalizeGoldenJson, sanitizeGoldenReports } from "./golden-report";
import type { AppState, CompanyGoldenReport, CompanyWorkspace } from "./types";

const old = "2026-10-29T10:00:00Z", recent = "2026-10-29T11:00:00Z";
const company = (extra: Partial<CompanyWorkspace> = {}): CompanyWorkspace => ({ id: "company", name: "Private workspace", members: [], actions: [], createdAt: old, updatedAt: old, ...extra });
const report = (id: string, extra: Partial<CompanyGoldenReport> = {}): CompanyGoldenReport => ({ ...normalizeGoldenJson({ executiveSummary: "Documented pricing workflow findings." }), id, fileName: "report.json", format: "json", version: 1, uploadedAt: old, ...extra });
const state = (workspaces: CompanyWorkspace[]): AppState => ({ ...SEED_STATE, companyWorkspaces: workspaces });

describe("company vault persistence", () => {
  it("defaults all required collections for null, scalar and array vault payloads", () => {
    for (const payload of [null, 42, "invalid", []]) {
      const hydrated = hydrateSavedState(payload);
      expect(hydrated.companyWorkspaces).toEqual([]);
      expect(hydrated.relationships).toEqual([]);
      expect(hydrated.memories).toEqual([]);
      expect(hydrated.mindprints).toEqual([]);
    }
  });
  it("malformed collection fields do not throw or erase valid local company data", () => {
    const malformed = { mindprints: {}, notes: null, reports: "bad", folders: {}, memories: [null, 1], relationships: {}, companyWorkspaces: [null, { id: "bad" }], audit: [{ id: "bad" }], settings: [] };
    const merged = mergeSavedState(malformed, state([company()]));
    expect(merged.companyWorkspaces.map(w => w.id)).toEqual(["company"]);
    expect(merged.memories).toEqual([]);
    expect(merged.audit).toEqual([]);
    expect(merged.folders).toEqual([]);
  });
  it("an older cloud payload without settings preserves this owner's settings", () => {
    const local = { ...state([company()]), settings: { ...SEED_STATE.settings, userName: "Private owner", workspace: "Private workspace" } };
    expect(mergeSavedState({}, local).settings).toEqual(local.settings);
  });
  it("hydrates an old vault without companyWorkspaces and preserves notes and reports", () => {
    const legacy = { notes: [{ id: "note", mindprintId: "person", author: "Owner", text: "Keep this", private: true, createdAt: old }], reports: [{ id: "report", mindprintId: "person", createdAt: old, version: 3, overall: 50, evidenceCount: 2 }] };
    const hydrated = hydrateSavedState(legacy);
    expect(hydrated.companyWorkspaces).toEqual([]);
    expect(hydrated.notes).toEqual(legacy.notes);
    expect(hydrated.reports).toEqual(legacy.reports);
  });
  it("cloud merge and subsequent hydration preserve independent company workspaces", () => {
    const merged = mergeSavedState(state([company({ id: "remote" })]), state([company({ id: "local" })]));
    const roundTrip = hydrateSavedState(JSON.parse(JSON.stringify(merged)));
    expect(roundTrip.companyWorkspaces?.map(w => w.id).sort()).toEqual(["local", "remote"]);
  });
  it("preserves a workspace deletion tombstone against an older device in both merge directions", () => {
    const deleted = company({ deletedAt: recent, updatedAt: recent });
    for (const merged of [mergeSavedState(state([deleted]), state([company()])), mergeSavedState(state([company()]), state([deleted]))]) {
      expect(merged.companyWorkspaces?.[0].deletedAt).toBe(recent);
      expect(merged.companyWorkspaces?.filter(w => !w.deletedAt)).toEqual([]);
    }
  });
  it("retains both independent report uploads even when another company revision wins", () => {
    const merged = mergeSavedState(state([company({ updatedAt: recent, goldenReports: [report("remote")] })]), state([company({ goldenReports: [report("local")] })]));
    expect(merged.companyWorkspaces?.[0].goldenReports?.map(r => r.id).sort()).toEqual(["local", "remote"]);
  });
  it("retains Golden Report deletion tombstones despite a newer unrelated company edit", () => {
    const merged = mergeSavedState(state([company({ goldenReports: [report("g", { deletedAt: recent })] })]), state([company({ updatedAt: "2026-10-29T12:00:00Z", goldenReports: [report("g")] })]));
    expect(merged.companyWorkspaces?.[0].goldenReports?.[0].deletedAt).toBe(recent);
  });
  it("uses the newest roster so member removal is not resurrected by a stale device", () => {
    const m = { id: "member", name: "Member", role: "", department: "", consentStatus: "authorized" as const, createdAt: old, updatedAt: old };
    const merged = mergeSavedState(state([company({ members: [m] })]), state([company({ updatedAt: recent, members: [] })]));
    expect(merged.companyWorkspaces?.[0].members).toEqual([]);
  });
  it("revoked consent survives cloud merge and contributes no analytical signals", () => {
    const m = { id: "member", name: "Member", role: "", department: "", mindprintId: "person", consentStatus: "authorized" as const, createdAt: old, updatedAt: old };
    const merged = mergeSavedState(state([company({ members: [m] })]), state([company({ updatedAt: recent, members: [{ ...m, consentStatus: "revoked", updatedAt: recent }] })]));
    const w = merged.companyWorkspaces?.[0];
    expect(w?.members[0].consentStatus).toBe("revoked");
    if (!w) throw new Error("Workspace missing");
    expect(deriveCompany(w, []).included).toBe(0);
  });
  it("never merges another access-code owner's local companies or notes", () => {
    const local = { ...state([company({ id: "previous-owner" })]), notes: [{ id: "private-note", mindprintId: "person", author: "Owner", text: "Private", private: true, createdAt: old }] };
    const merged = reconcileOwnerVault(state([company({ id: "current-owner" })]), local, "previous", "current");
    expect(merged.companyWorkspaces?.map(w => w.id)).toEqual(["current-owner"]);
    expect(merged.notes).toEqual([]);
    expect(reconcileOwnerVault(null, local, "previous", "current").companyWorkspaces).toEqual([]);
  });
  it("versioning includes removed uploads and survives sanitization and cloud merge", () => {
    const history = [report("v1", { deletedAt: recent }), report("v2", { version: 2 })];
    const cleaned = sanitizeGoldenReports(history);
    expect(nextGoldenVersion(cleaned, "report.json")).toBe(3);
    const merged = mergeSavedState(state([company({ goldenReports: history })]), state([]));
    expect(nextGoldenVersion(merged.companyWorkspaces?.[0].goldenReports, "report.json")).toBe(3);
    expect(nextGoldenVersion(cleaned, "different.json")).toBe(1);
  });
});