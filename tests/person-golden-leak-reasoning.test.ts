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
    expect(result[0].blindSpots.some(s=>/not evidence|not mark/i.test(s))).toBe(true);
  });
  it("refuses to attach reports to unrelated people", () => {
    expect(runLeakReasoning({...mindprint,id:"person-2"},[report])).toEqual([]);
  });
  it("shows missing evidence as a blind spot, not a fact about a person", () => {
    const result=runLeakReasoning({...mindprint,evidence:[]},[report]);
    expect(result[0].assessment).toBe("unconfirmed");
    expect(result[0].blindSpots.some(x=>x.includes("No source-attributed"))).toBe(true);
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
