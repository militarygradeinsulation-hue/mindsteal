import { describe, expect, it } from "vitest";
import { extractEvidence } from "./extract";
import type { Mindprint, ReportVersion, SourceDocument } from "./types";
import {
  buildPaidReportChatContext, buildVaultReportChatContext,
  findVaultReport, isReportChatMode, paidAskReportUrl, paidReportText,
  reportChatSystemPrompt, vaultAskReportUrl,
} from "./report-chat-context";

function profile(id: string, name: string): Mindprint {
  const sources: SourceDocument[] = [{
    id: "source-" + id, type: "linkedin_post", name: name + " public post",
    date: "2026-09-20", url: "https://example.com/" + id,
    observationType: "observed", reliability: 0.75,
    text: "We use data to review our operating process. The team runs a thirty-day pilot before a new system is launched. We measure outcomes, discuss the risks, and document our decisions.",
  }];
  return {
    id, subject: { name, role: "Operations leader", company: "Example Company", headline: "Team systems" },
    goal: "Understand", depth: "Full Intelligence", sources, evidence: extractEvidence(sources),
    createdAt: "2026-09-20T12:00:00Z", updatedAt: "2026-09-21T12:00:00Z",
    demo: false, favorite: false, pinned: false, tags: [], stakeholderRole: "Unassigned",
    snapshots: [], crmStatus: "not_synced",
  };
}
const report: ReportVersion = {
  id: "rep_abc", mindprintId: "mp_a", version: 3, format: "full",
  createdAt: "2026-10-30T10:00:00Z", overall: 40, evidenceCount: 8,
};

describe("Ask This Report isolation and evidence", () => {
  it("finds only the selected report in its owner's vault", () => {
    const a = profile("mp_a", "Person Alpha");
    const b = profile("mp_b", "Person Beta");
    const state = { reports: [report], mindprints: [a, b] };
    const found = findVaultReport(state, "rep_abc");
    expect(found?.mindprint.subject.name).toBe("Person Alpha");
    expect(findVaultReport(state, "rep_other")).toBe(null);
    expect(findVaultReport({ reports: [report], mindprints: [b] }, "rep_abc")).toBe(null);
    expect(findVaultReport(null, "rep_abc")).toBe(null);
  });
  it("builds evidence for one person and never includes a second person's report", () => {
    const a = profile("mp_a", "Person Alpha");
    const b = profile("mp_b", "Private Person Beta");
    const state = { reports: [report], mindprints: [a, b] };
    const found = findVaultReport(state, report.id)!;
    const context = buildVaultReportChatContext(found.report, found.mindprint);
    expect(context.reportId).toBe(report.id);
    expect(context.subject).toBe("Person Alpha");
    expect(context.context).toContain("Person Alpha");
    expect(JSON.parse(context.context).subject.name).toBe("Person Alpha");
    expect(context.context).toContain("thirty-day pilot");
    expect(context.context).toContain("source-mp_a");
    expect(context.context).not.toContain("Private Person Beta");
    expect(context.context).not.toContain("source-mp_b");
  });
  it("recovers saved passages even when a legacy report has no stored evidence", () => {
    const a = { ...profile("mp_a", "Person Alpha"), evidence: [] };
    const context = buildVaultReportChatContext(report, a);
    const parsed = JSON.parse(context.context);
    expect(parsed.evidence.length).toBeGreaterThan(0);
    expect(parsed.evidence.every((e: { quote: string }) => a.sources.some(s => s.text.includes(e.quote)))).toBe(true);
    expect(a.evidence).toHaveLength(0);
  });
  it("extracts readable, cited report content without executing HTML", () => {
    const html = "<h1>Person Alpha</h1><h2>Decision architecture</h2><p>Reports cite R&amp;D and &quot;pilot&quot; evidence.</p>" +
      "<h2>Source record</h2><p>Operations interview: https://example.com/alpha</p><script>alert('evil')</script>";
    const extracted = paidReportText(html);
    expect(extracted).toContain("SECTION: Decision architecture");
    expect(extracted).toContain('R&D and "pilot" evidence');
    expect(extracted).toContain("https://example.com/alpha");
    expect(extracted).not.toContain("alert");
    const context = buildPaidReportChatContext("order-1", html, {
      name: "Person Alpha", sourceCount: 2, evidenceCount: 9, confidence: "Moderate",
    });
    expect(context.subject).toBe("Person Alpha");
    expect(context.sourceCount).toBe(2);
    expect(context.context).toContain("Decision architecture");
    expect(context.context).toContain("Moderate");
  });
  it("prints clickable report-specific links, never a generic chat destination", () => {
    expect(vaultAskReportUrl("rep_a", "")).toBe("/reports/rep_a?ask=1");
    expect(vaultAskReportUrl("rep_a")).toContain("/reports/rep_a?ask=1");
    const paid = paidAskReportUrl("00000000-0000-4000-8000-000000000001", "secret-encoded", "https://mindsteal.lovable.app/");
    expect(paid).toContain("/ask-report?id=00000000-0000-4000-8000-000000000001");
    expect(paid).toContain("&token=secret-encoded");
  });
  it("never describes a professional report as a clinical or deterministic life forecast", () => {
    expect(isReportChatMode("business")).toBe(true);
    expect(isReportChatMode("life")).toBe(true);
    expect(isReportChatMode("fate")).toBe(false);
    const life = reportChatSystemPrompt("life");
    expect(life).toMatch(/NOT predictable/i);
    expect(life).toMatch(/hypothetical paths/i);
    expect(life).toMatch(/Never infer someone's family/i);
    const business = reportChatSystemPrompt("business");
    expect(business).toMatch(/conditional scenarios/i);
    expect(business).toMatch(/30\/60\/90-day indicators/i);
    const reportMode = reportChatSystemPrompt("report");
    expect(reportMode).toMatch(/Cite specific evidence IDs/i);
    expect(reportMode).toMatch(/not calibrated probabilities/i);
  });
});
