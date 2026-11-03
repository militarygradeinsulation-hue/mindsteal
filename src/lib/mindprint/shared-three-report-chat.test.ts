import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { SEED_STATE } from "./seed";
import { makeReportShareToken, findShare } from "./report-share-policy";
import type { AppState, Mindprint, ReportVersion } from "./types";
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

describe("shared report three-view and simulated subject chat", () => {
  it("does not grant access to unrelated profiles or reports", () => {
    const token = makeReportShareToken("owner");
    const person = { id: "person", demo: false, sources: [], evidence: [], subject: { name: "Example Person" } } as unknown as Mindprint;
    const report = { id: "intel-1", mindprintId: "person", format: "intel" } as ReportVersion;
    const state: AppState = {
      ...SEED_STATE, mindprints: [person, { ...person, id: "unrelated" }],
      reports: [report, { ...report, id: "other", mindprintId: "unrelated" }],
      shares: [{ id: "share", reportId: "intel-1", mindprintId: "person", token, createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 300000).toISOString() }],
    };
    expect(findShare(state, token)?.report.id).toBe("intel-1");
    expect(findShare(state, token)?.person.id).toBe("person");
    expect(findShare(state, token + "a")).toBeNull();
  });
  it("switches Quick, Full and Intel without fetching any other private report", () => {
    const shared = read("../../routes/shared-intel.$token.tsx");
    const document = read("../../routes/reports.$id.tsx");
    expect(shared).toContain('["quick", "full", "intel"]');
    expect(shared).toContain('format={format}');
    expect(document).toContain('report: { ...report, format }');
    expect(shared).not.toContain("getGateUser");
  });
  it("keeps Quick, Full and Intel selectors visible at the top for both owner and shared reports", () => {
    const shared = read("../../routes/shared-intel.$token.tsx");
    const owner = read("../../routes/reports.$id.tsx");
    expect(shared).toContain('sticky top-0');
    expect(shared).toContain('aria-label="Choose Quick, Full or Intel report"');
    expect(shared).toContain('format={format}');
    expect(owner).toContain('aria-label="Report views"');
    expect(owner).toContain('setOwnerView(view)');
    expect(owner).toContain('format: ownerView');
  });
  it("shows Ask This Report while preventing access to the workspace Council", () => {
    const shared = read("../../routes/shared-intel.$token.tsx");
    const chat = read("./report-chat.server.ts");
    expect(shared).toContain('scope="shared"');
    expect(shared).toContain("Ask This Report");
    expect(chat).toContain('if (scope === "shared")');
    expect(chat).toContain("findShare(state, token)");
    expect(chat).toContain("approved.report.id !== reportId");
    expect(chat).toContain('scope === "shared" && (councilRoles.length || personIds.length');
    expect(chat).toContain("publicSharePerson(approved.person)");
  });
  it("uses the same token-scoped identity to initialize shared chat and render its conversation", () => {
    const ui = read("../../components/mp/report-assistant.tsx");
    expect(ui).toContain('const identity = scope + ":" + reportId + (scope === "shared" ? ":" + token?.slice(-12) : "");');
    expect(ui).toContain('setInitial({ identity, messages: readHistory(scope, reportId, token) });');
    expect(ui).toContain("initial.identity !== identity");
    expect(ui).not.toContain('setInitial({ identity: scope + ":" + reportId,');
  });
  it("uses a labeled, first-person report simulation and session-only conversations", () => {
    const chat = read("./report-chat.server.ts");
    const ui = read("../../components/mp/report-assistant.tsx");
    expect(chat).toContain("subjectRoleplayInstructions(access.context.subject");
    expect(ui).toContain('scope === "shared" ? "subject" : "joseph"');
    expect(ui).toContain("This is not the actual person");
    expect(ui).toContain('scope === "paid" || scope === "shared" ? window.sessionStorage');
    expect(ui).toContain('scope === "shared" ? ":" + (token?.slice(-16)');
  });
});
