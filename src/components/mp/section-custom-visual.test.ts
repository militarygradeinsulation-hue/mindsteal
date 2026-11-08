import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SectionCustomVisual } from "./section-custom-visual";
import { analyzeReportSection } from "../../lib/mindprint/report-section-analysis";

describe("actual section charts", () => {
  it("renders axis-based SVG bars for percentages, never a substitute list of ideas", () => {
    const html = renderToStaticMarkup(createElement(SectionCustomVisual, { analysis: analyzeReportSection("Conversion", ["Sales: 18%", "Renewals: 32%"]) }));
    expect(html).toContain("<svg"); expect(html).toContain("Horizontal bar chart");
    expect(html).toContain("100%"); expect(html).toContain("<rect"); expect(html).not.toContain("IDEA 1");
  });
  it("renders a proportional source donut with counts from the selected section", () => {
    const html = renderToStaticMarkup(createElement(SectionCustomVisual, { analysis: analyzeReportSection("Evidence sources", ["These are the pages linked in this selected section."], ["https://one.example/a", "https://one.example/b", "https://two.example/c"]) }));
    expect(html).toContain("Donut chart"); expect(html).toContain("stroke-dasharray"); expect(html).toContain("3 linked source pages"); expect(html).toContain("67%");
  });
  it("renders connected SVG graph nodes for narrative text and reading-order flow for steps", () => {
    const graph = renderToStaticMarkup(createElement(SectionCustomVisual, { analysis: analyzeReportSection("Executive summary", ["Professional sources describe a focus on detailed examples.", "The claim remains uncertain until the original records are verified."]) }));
    expect(graph).toContain("Connected graph"); expect(graph).toContain("<path"); expect(graph).toContain('role="button"'); expect(graph).not.toContain("Key ideas");
    const flow = renderToStaticMarkup(createElement(SectionCustomVisual, { analysis: analyzeReportSection("Implementation plan", ["First verify current CRM ownership before changing the workflow.", "Then review the records before routing the next group of leads."]) }));
    expect(flow).toContain("Flow graph"); expect(flow).toContain("marker-end");
  });
});
