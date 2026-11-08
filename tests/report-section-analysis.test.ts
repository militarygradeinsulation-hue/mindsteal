import { describe, expect, it } from "vitest";
import { analyzeReportSection } from "../src/lib/mindprint/report-section-analysis";

describe("section-specific reader and chart logic", () => {
  it("builds different chart types from distinct report sections", () => {
    const conversion = analyzeReportSection("Sales conversion", [
      "Lead stage A converts at 18% of qualified requests.",
      "Proposal stage B converts at 32% of qualified requests.",
    ]);
    const exposure = analyzeReportSection("Estimated loss", [
      "The estimated exposure is $25,000 per year based on stated assumptions.",
      "A second scenario projects $65,000 in exposure.",
    ]);
    const plan = analyzeReportSection("Implementation plan", [
      "First verify current CRM field ownership in the workflow.",
      "Then test routing and validate the next stage of handoffs.",
      "Finally audit results after the changes.",
    ]);
    const citations = analyzeReportSection("Research footprint", [
      "The research links identify source material that can be checked.",
    ], ["https://example.org/a", "https://example.org/b"]);
    expect(conversion.chart.kind).toBe("percent");
    expect(conversion.chart.points.map(x => x.value)).toEqual([18, 32]);
    expect(exposure.chart.kind).toBe("money");
    expect(exposure.chart.points.map(x => x.value)).toEqual([25000, 65000]);
    expect(plan.chart.kind).toBe("stages");
    expect(citations.chart.kind).toBe("sources");
    expect(new Set([conversion.chart.kind, exposure.chart.kind, plan.chart.kind, citations.chart.kind]).size).toBe(4);
  });
  it("does not invent statistics when the section contains only prose", () => {
    const result = analyzeReportSection("Communication preferences", [
      "Published messages show a preference for clear examples and written context.",
      "A professional interview describes asking for specific definitions before starting work.",
    ]);
    expect(result.chart.kind).toBe("signals");
    expect(result.chart.points.every(x => x.context.length > 20)).toBe(true);
    expect(result.chart.points[0].label).toContain("Published");
    expect(analyzeReportSection("Thinking Architecture", ["Thinking patterns emphasize comparing options before making decisions."]).chart.kind).toBe("mindmap");
    expect(analyzeReportSection("Decision Architecture", ["Decision processes appear to ask for written context and proof."]).chart.kind).toBe("decision");
    expect(analyzeReportSection("Trust Architecture", ["Trust statements emphasize visible examples and clear outcomes."]).chart.kind).toBe("proof");
  });
  it("counts distinct linked pages per website instead of using reading-order numbers", () => {
    const result = analyzeReportSection("Evidence sources", ["Linked source material can be reviewed in full."],
      ["https://alpha.example/a", "https://alpha.example/b", "https://alpha.example/a", "https://beta.example/a", "not-a-url"]);
    expect(result.chart.kind).toBe("sources");
    expect(result.chart.points.map(p => [p.label, p.value])).toEqual([["alpha.example", 2], ["beta.example", 1]]);
  });
  it("retains short numeric statements for real quantitative axes", () => {
    expect(analyzeReportSection("Results", ["Sales: 18%", "Renewals: 32%"]).chart.points.map(p => p.value)).toEqual([18,32]);
  });
  it("simplifies the clicked section and keeps its uncertainty visible", () => {
    const result = analyzeReportSection("Executive summary", [
      "The available data indicates conversion friction in the onboarding process.",
      "The modeled estimates have not been verified with internal CRM records.",
      "Check the client journey before applying any corrective action.",
    ]);
    expect(result.simple.join(" ")).toMatch(/suggests|onboarding/i);
    expect(result.caveats.join(" ")).toMatch(/not been verified/i);
  });
});
