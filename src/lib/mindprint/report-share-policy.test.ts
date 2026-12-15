import { describe, expect, it } from "vitest";
import { recordReportView, unseenReportViews, preserveServerViews } from "./report-view-events";
import { readFileSync } from "node:fs";
import { SEED_STATE } from "./seed";
import type { AppState, Mindprint, ReportVersion } from "./types";
import { findShare, makeReportShareToken, ownerFromShareToken, publicSharePerson, addMissingShareReport, type ReportShare } from "./report-share-policy";
import { HOMEPAGE_SHOWCASE, isPermanentHomepageReport, homepageShowcaseUrl } from "./homepage-showcase";

const person = {
  id: "person_1", demo: false, subject: { name: "Example Professional", role: "Advisor", company: "Example Co.", headline: "Advisor" },
  aboutMe: "Private owner context", assignee: "Private internal owner", folder: "Client folder", favorite: true, pinned: true,
  tags: ["private"], crmStatus: "synced", stakeholderRole: "Champion",
  sources: [
    { id: "source_public", type: "article", text: "Public interview", observationType: "observed" },
    { id: "source_private", type: "meeting_notes", text: "Private meeting", observationType: "user_provided" },
  ],
  evidence: [
    { id: "ev_public", sourceId: "source_public", rawExcerpt: "Professional public work" },
    { id: "ev_private", sourceId: "source_private", rawExcerpt: "Private meeting details" },
  ],
  snapshots: [{ id: "private" }], decisionCases: [{ id: "private_case" }],
} as unknown as Mindprint;
const intel = { id: "report_1", mindprintId: person.id, format: "intel", version: 1 } as ReportVersion;
const makeState = (token: string, overrides: Record<string, unknown> = {}): AppState => ({
  ...SEED_STATE, mindprints: [person], reports: [intel],
  shares: [{ id: "link_1", token, reportId: intel.id, mindprintId: person.id,
    createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 60_000).toISOString(), ...overrides }],
});

describe("isolated public Intel report capabilities", () => {
  it("records and deduplicates report-link openings", () => {
    const token = makeReportShareToken("owner");
    const firstShare = makeState(token).shares[0] as ReportShare;
    const first = recordReportView(firstShare, "visitor-1", "2026-11-03T13:00:00Z", "view-1");
    expect(first.recorded).toBe(true);
    expect(unseenReportViews(first.share)).toBe(1);
    expect(recordReportView(first.share, "visitor-1", "2026-11-03T13:05:00Z", "view-2").recorded).toBe(false);
    expect(recordReportView(first.share, "visitor-2", "2026-11-03T13:05:00Z", "view-3").recorded).toBe(true);
    expect(unseenReportViews({ ...first.share, viewedReadAt: "2026-11-03T13:10:00Z" })).toBe(0);
    expect(preserveServerViews([firstShare], [first.share])[0].viewCount).toBe(1);
  });

  it("issues high entropy token with a stable owner hint and rejects malformed tokens", () => {
    const first = makeReportShareToken("owner");
    const second = makeReportShareToken("owner");
    expect(first).not.toBe(second);
    expect(first.split(".")[1]).toHaveLength(43);
    expect(ownerFromShareToken(first)).toBe("owner");
    expect(ownerFromShareToken(first.slice(0, -2))).toBeNull();
    expect(ownerFromShareToken("owner.report_1")).toBeNull();
  });
  it("accepts only matching saved Intel version and the full secret", () => {
    const token = makeReportShareToken("owner");
    expect(findShare(makeState(token), token)?.report.id).toBe(intel.id);
    expect(findShare(makeState(token), makeReportShareToken("owner"))).toBeNull();
    expect(findShare(makeState(token, { reportId: "somebody_else" }), token)).toBeNull();
    expect(findShare({ ...makeState(token), reports: [{ ...intel, format: "quick" }] }, token)).toBeNull();
    expect(findShare({ ...makeState(token), mindprints: [] }, token)).toBeNull();
  });
  it("allows unlimited, non-expiring access only for four explicitly featured links", () => {
    expect(HOMEPAGE_SHOWCASE).toHaveLength(4);
    for (const item of HOMEPAGE_SHOWCASE) {
      expect(ownerFromShareToken(item.token)).toBe("owner");
      expect(isPermanentHomepageReport(item.token)).toBe(true);
      expect(homepageShowcaseUrl(item.token)).toContain("/shared-intel/");
      const state = makeState(item.token, { expiresAt: "2020-01-01T00:00:00Z", viewCount: 999999 });
      expect(findShare(state, item.token)?.person.subject.name).toBe("Example Professional");
      expect(findShare(makeState(item.token, { revokedAt: new Date().toISOString() }), item.token)).toBeNull();
    }
    const temporary = makeReportShareToken("owner");
    expect(isPermanentHomepageReport(temporary)).toBe(false);
    expect(findShare(makeState(temporary, { expiresAt: "2020-01-01T00:00:00Z" }), temporary)).toBeNull();
  });
  it("denies expired and revoked links", () => {
    const token = makeReportShareToken("owner");
    expect(findShare(makeState(token, { expiresAt: new Date(Date.now() - 1000).toISOString() }), token)).toBeNull();
    expect(findShare(makeState(token, { revokedAt: new Date().toISOString() }), token)).toBeNull();
  });
  it("exports professional report data without unrelated owner or meeting details", () => {
    const sanitized = publicSharePerson({
      ...person,
      attachedGoldenReports: [{
        id: "private-upload", fileName: "private.pdf", format: "pdf", version: 1,
        uploadedAt: "2026-11-16", title: "Confidential", executiveSummary: "Private report",
        findings: [], leaks: [], matchedMindprintIds: [person.id],
      }],
    });
    expect(sanitized.subject.name).toBe(person.subject.name);
    expect(sanitized.evidence.map(e => e.id)).toEqual(["ev_public"]);
    expect(sanitized.sources.map(s => s.id)).toEqual(["source_public"]);
    expect(sanitized.decisionCases).toEqual([]);
    expect(sanitized.snapshots).toEqual([]);
    expect(sanitized.aboutMe).toBeUndefined();
    expect(sanitized.dossier).toBeUndefined();
    expect(sanitized.goldenReportIds).toEqual([]);
    expect(sanitized.attachedGoldenReports).toEqual([]);
    expect(sanitized.assignee).toBeUndefined();
    expect(sanitized.tags).toEqual([]);
  });
  it("does not expose owner-provided documents or derived private information", () => {
    const quote = "The company managed a private project implementation.";
    const p = { ...person, sources: [...person.sources, { ...person.sources[0], id: "upload", type: "article" as const, text: quote, name: "Private upload", url: "https://example.org/upload", observationType: "user_provided" as const }],
      researchGraph: { engine: "local" as const, pages: 1, facts: [{ kind: "process" as const, quote, sourceUrl: "https://example.org/upload", sourceTitle: "Private upload", basis: "source_quote" as const }] },
      requestedResearch: [{ question: "Private owner question", searchedAt: "2026-12-09", findings: [], status: "not_found" as const }] };
    const result = publicSharePerson(p);
    expect(result.sources.some(s => s.id === "upload")).toBe(false);
    expect(result.researchGraph).toBeUndefined();
    expect(result.requestedResearch).toBeUndefined();
    expect(JSON.stringify(result)).not.toContain(quote);
  });
  it("public route never loads app shell, workspace gate, or a report assistant", () => {
    const route = readFileSync(new URL("../../routes/shared-intel.$token.tsx", import.meta.url), "utf8");
    const document = readFileSync(new URL("../../routes/reports.$id.tsx", import.meta.url), "utf8");
    expect(route).toContain('"/shared-intel/$token"');
    expect(route).toContain("SharedIntelReport");
    expect(route).not.toContain("import { AppShell");
    expect(route).not.toContain("checkUnlocked");
    expect(route).not.toContain("ReportChatPanel");
    expect(route).not.toContain("Ask This Report");
    expect(document).toContain('!shared && <ReportAssistant');
    expect(document).toContain("Share Intel Report Only");
  });
});

describe("targeted Intel report sharing", () => {
  it("uses the saved cloud report without needing any browser snapshot", () => {
    const state = makeState(makeReportShareToken("owner"));
    expect(addMissingShareReport(state, "owner", intel.id)).toBe(state);
  });
  it("adds only a missing report and matching profile while preserving unrelated state and existing links", () => {
    const state = makeState(makeReportShareToken("owner"));
    const nextPerson = { ...person, id: "person_2" };
    const nextReport = { ...intel, id: "report_2", mindprintId: nextPerson.id };
    const next = addMissingShareReport(state, "owner", nextReport.id, { owner: "owner", person: nextPerson, report: nextReport });
    expect(next.reports).toEqual([intel, nextReport]);
    expect(next.mindprints).toEqual([person, nextPerson]);
    expect(next.shares).toBe(state.shares);
    expect(state.reports).toHaveLength(1);
  });
  it("rejects cross-owner snapshots, mismatched profiles and non-Intel reports", () => {
    const state = { ...makeState(makeReportShareToken("owner")), reports: [] };
    const snapshot = { owner: "other", person, report: intel };
    expect(() => addMissingShareReport(state, "owner", intel.id, snapshot)).toThrow();
    expect(() => addMissingShareReport(state, "owner", intel.id, { ...snapshot, owner: "owner", person: { ...person, id: "other" } })).toThrow();
    expect(() => addMissingShareReport(state, "owner", intel.id, { ...snapshot, owner: "owner", report: { ...intel, format: "quick" } })).toThrow();
  });
});
