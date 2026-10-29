import { describe, test, expect } from "bun:test";
import { parseGoldenReportFile, goldenMatches } from "../src/lib/mindprint/golden-report.ts";

describe("Company Golden Report intake", () => {
  test("normalizes the Golden Report structure without fabricating records", async () => {
    const sample = {
      companyName: "Example Machine Works",
      title: "Golden Report 2026",
      executiveSummary: "Operations delays and quote handoffs.",
      exposureLow: 25000,
      exposureHigh: 60000,
      findings: [{
        title:"Quote turnaround delay",summary:"Approvals are delayed at handoffs",
        severity:"high",verified:true,exposureLow:25000,exposureHigh:60000,
        evidence:[{label:"Observed",value:"Quote follow-up takes five days"}],
        recommendations:[{title:"Define a quote owner"}],
      }],
      leaks:[{name:"Quote leakage",rootCause:"Unassigned handoff",annualLow:25000,annualHigh:60000}],
    };
    const report=await parseGoldenReportFile(new File([JSON.stringify(sample)],"golden.json",{type:"application/json"}));
    expect(report.companyName).toBe(sample.companyName);
    expect(report.findings).toHaveLength(1);
    expect(report.findings[0].verified).toBe(true);
    expect(report.findings[0].evidence).toEqual(["Quote follow-up takes five days"]);
    expect(report.leaks[0].annualHigh).toBe(60000);
    expect(report.exposureHigh).toBe(60000);
  });
  test("rejects unrelated JSON and image-only PDF", async () => {
    await expect(parseGoldenReportFile(new File(['{"hello":"world"}'],"unrelated.json"))).rejects.toThrow();
    await expect(parseGoldenReportFile(new File(["%PDF-1.4\n%%EOF"],"scan.pdf"))).rejects.toThrow();
  });
  test("parses explicit text findings but does not invent finance data", async () => {
    const content="Executive Summary\nOur team identified gaps in order processing.\nFinding: Quote delays between operations and sales\nThe review found handoff responsibilities missing.\nLeak: Missed follow ups at quote approval\nObserved delays documented during interviews.";
    const report=await parseGoldenReportFile(new File([content],"golden.md"));
    expect(report.findings.length).toBe(1);
    expect(report.leaks.length).toBe(1);
    expect(report.exposureHigh).toBeUndefined();
  });
  test("only emits candidate topic connections when both sides have matching terms", async () => {
    const report=await parseGoldenReportFile(new File([JSON.stringify({summary:"Workflow review",findings:[{title:"Decision approval bottleneck",summary:"Escalation process takes too long"}]})],"golden.json"));
    const matches=goldenMatches(report,[{label:"Decision style: consensus",people:["Alex"],records:3},{label:"Storytelling",people:["Sam"],records:4}]);
    expect(matches.length).toBeGreaterThan(0);
    expect(matches.every(x=>x.signal.people.includes("Alex"))).toBe(true);
  });
});
