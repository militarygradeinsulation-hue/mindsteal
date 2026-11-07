import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { runLeakReasoning } from "../src/lib/mindprint/leak-reasoning";
import type { Mindprint, CompanyGoldenReport } from "../src/lib/mindprint/types";

const mindprint = {
  id:"person-1", subject:{name:"Person Example",company:"Example Corp"},
  evidence:[{
    id:"e1",sourceId:"s1",sourceName:"Public interview",
    sourceUrl:"https://example.org/interview",
    rawExcerpt:"We need a clearer operational handoff process between sales and service because customer records are often incomplete.",
    normalizedSignal:"Operational handoff process and incomplete customer records",
    observationType:"observed",confidence:0.75,
  }],
} as unknown as Mindprint;
const report = {
  id:"report-1", fileName:"Golden Report.pdf", companyName:"Example Corp",
  matchedMindprintIds:["person-1"], findings:[{
    title:"Incomplete operational handoffs",
    summary:"Customer records are missing key details during operational handoff between sales and service.",
    verified:false,
    evidence:["CRM migration audit lists incomplete handoff data."],
    recommendations:[],
  }], leaks:[],
} as unknown as CompanyGoldenReport;

describe("person Golden Report leak reasoning", () => {
  it("links report passages to actual profile sources without inventing causation", () => {
    const result=runLeakReasoning(mindprint,[report]);
    expect(result).toHaveLength(1);
    expect(result[0].assessment).toBe("documented_overlap");
    expect(result[0].evidence[0].source).toBe("Public interview");
    expect(result[0].evidence[0].url).toBe("https://example.org/interview");
    expect(result[0].evidenceStatus.some(s=>/not mark|authority|involvement/i.test(s))).toBe(true);
    expect(result[0].blindSpots.some(s=>/handoff|approval|upstream|field/i.test(s))).toBe(true);
    expect(result[0].followUp.some(s=>/timestamp|time.stamp|handoff/i.test(s))).toBe(true);
  });
  it("refuses to attach reports to unrelated people", () => {
    expect(runLeakReasoning({...mindprint,id:"person-2"},[report])).toEqual([]);
  });
  it("shows missing evidence as a blind spot, not a fact about a person", () => {
    const result=runLeakReasoning({...mindprint,evidence:[]},[report]);
    expect(result[0].assessment).toBe("unconfirmed");
    expect(result[0].evidenceStatus.some(x=>x.includes("No attributable"))).toBe(true);
    expect(result[0].blindSpots.some(x=>x.includes("handoff"))).toBe(true);
  });
  it("does not treat generic job-search advice as evidence of company process errors", () => {
    const genericArticle = {
      ...mindprint, evidence: [{...mindprint.evidence[0],
        rawExcerpt:"Did you improve a process, save time, reduce errors, help increase revenue, or make something easier for your team or customers?",
        normalizedSignal:"Career advice about documenting achievements",
      }],
    } as unknown as Mindprint;
    const errors = {...report, findings:[{
      title:"Process errors", summary:"Investigate recurring process errors in the company.",
      verified:false, evidence:[], recommendations:[],
    }] } as unknown as CompanyGoldenReport;
    const [item] = runLeakReasoning(genericArticle,[errors]);
    expect(item.assessment).toBe("unconfirmed");
    expect(item.evidence).toHaveLength(0);
    expect(item.blindSpots.length).toBeGreaterThan(1);
    expect(item.blindSpots.every(x => !x.includes("Shared terminology is not evidence"))).toBe(true);
  });
  it("creates different, actionable investigation steps for billing versus handoffs", () => {
    const billing = {...report, findings:[{
      title:"Unbilled service milestones",
      summary:"Completed service deliveries have missing invoices and delayed payments.",
      verified:false, evidence:[], recommendations:[],
    }]} as unknown as CompanyGoldenReport;
    const [handoff] = runLeakReasoning(mindprint,[report]);
    const [invoicing] = runLeakReasoning(mindprint,[billing]);
    expect(handoff.investigationFocus).toMatch(/handoff/i);
    expect(invoicing.investigationFocus).toMatch(/bill|invoice/i);
    expect(handoff.blindSpots[0]).not.toBe(invoicing.blindSpots[0]);
    expect(invoicing.followUp.join(" ")).toMatch(/invoice|contract|cash receipt/i);
  });
  it("keeps page-text PDF imports as research leads, not verified findings or personal attribution", () => {
    const pdf = {...report, format:"pdf", findings:[{
      title:"Pages 1–3 source excerpts",
      summary:"General narrative from a PDF introduction discussing process and work.",
      verified:false, evidence:[], recommendations:[],
    }]} as unknown as CompanyGoldenReport;
    const [item] = runLeakReasoning(mindprint,[pdf]);
    expect(item.isUnstructuredPdfExcerpt).toBe(true);
    expect(item.assessment).toBe("unconfirmed");
    expect(item.evidenceStatus.join(" ")).toMatch(/PDF|text extract/);
    expect(item.blindSpots.join(" ")).toMatch(/claim|outcome|divergence/i);
  });
  it("investigates an executive-summary-only report instead of showing an empty dashboard", () => {
    const summaryOnly = {
      ...report,
      findings: [], leaks: [],
      executiveSummary: "Recurring invoice delays and unbilled work are suspected in customer billing.",
    } as unknown as CompanyGoldenReport;
    const items = runLeakReasoning(mindprint, [summaryOnly]);
    expect(items).toHaveLength(1);
    expect(items[0].issue).toMatch(/Executive summary/);
    expect(items[0].investigationFocus).toMatch(/Billing/);
    expect(items[0].blindSpots).not.toHaveLength(0);
    expect(items[0].assessment).toBe("unconfirmed");
  });
  it("keeps the uploaded report panel collapsed and offers explicit reasoning", () => {
    const component=readFileSync(new URL("../src/components/mp/person-golden-report-connections.tsx",import.meta.url),"utf8");
    expect(component).toContain("<details className=");
    expect(component).toContain("Attached Golden Reports");
    expect(component).toContain("Run Leak Reasoning");
    const dashboard=readFileSync(new URL("../src/components/mp/leak-reasoning-dashboard.tsx",import.meta.url),"utf8");
    expect(component).toContain("<LeakReasoningDashboard");
    expect(dashboard).toContain("Minimize analysis");
    expect(dashboard).toContain("Evidence coverage");
    expect(dashboard).toContain("Blind spots to investigate");
  });
  it("provides linked report data to profile bot with safeguards", () => {
    const ui=readFileSync(new URL("../src/components/mp/person-assistant.tsx",import.meta.url),"utf8");
    const server=readFileSync(new URL("../src/lib/mindprint/chat.server.ts",import.meta.url),"utf8");
    expect(ui).toContain("goldenReports:");
    expect(ui).toContain("matchedMindprintIds?.includes(mp.id)");
    expect(server).toContain("r.linkedMindprintId === mindprintId");
    expect(server).toContain("Uploaded estimates are not independently verified");
  });
});
