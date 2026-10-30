import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { buildModel } from "./model";
import { ANALYSIS_PIPELINE_STAGES, analysisPipelineSummary } from "./analysis-pipeline";
import { AnalysisPipelinePage } from "@/components/mp/analysis-pipeline-page";
import type { Mindprint, ReportVersion, SourceDocument } from "./types";

const exampleSource: SourceDocument = {
  id: "interview-1",
  type: "article",
  name: "Public interview",
  date: "2026-10-27",
  observationType: "user_provided",
  reliability: 0.8,
  url: "https://example.com/interview",
  text: "We use data and metrics to measure results. We pilot changes before implementation. Our team evaluates the risks and verifies ROI before every launch.",
};
const base = (overrides: Partial<Mindprint> = {}): Mindprint => ({
  id: "mp-sample",
  subject: { name: "Alex Example", headline: "", role: "Director", company: "Example Corp", linkedinUrl: "https://www.linkedin.com/in/alex-example" },
  sources: [], evidence: [], goal: "Understand", depth: "Full Intelligence",
  createdAt: "2026-10-28", updatedAt: "2026-10-29",
  demo: false, favorite: false, pinned: false,
  tags: [], stakeholderRole: "Unassigned", snapshots: [], crmStatus: "not_synced",
  ...overrides,
});
const report: ReportVersion = {
  id: "report-1", mindprintId: "mp-sample", version: 4,
  createdAt: "2026-10-29", overall: 0, evidenceCount: 0, format: "full",
};

describe("universal second-page analysis pipeline", () => {
  it("matches the actual ten stages of the interactive scanner", () => {
    const steps = analysisPipelineSummary(base(), buildModel(base()), report).steps;
    expect(steps).toHaveLength(10);
    expect(steps.map(step => step.title)).toEqual([...ANALYSIS_PIPELINE_STAGES]);
    expect(steps.map(step => step.number)).toEqual([1,2,3,4,5,6,7,8,9,10]);
    expect(steps[9].status).toBe("saved");
  });

  it("does not treat a LinkedIn URL as retrieved profile data", () => {
    const mp = base();
    const summary = analysisPipelineSummary(mp, buildModel(mp), report);
    expect(summary.hasLinkedInReference).toBe(true);
    expect(summary.sourceCount).toBe(0);
    expect(summary.evidenceCount).toBe(0);
    expect(summary.modelConfidence).toBe("Not available");
    expect(summary.steps[0].status).toBe("limited");
    expect(summary.steps[5].result).toMatch(/no evidence-backed/i);
    expect(summary.steps[6].status).toBe("limited");
  });

  it("uses actual source and evidence counts instead of copied screenshot numbers", () => {
    const mp = base({ sources: [exampleSource], depth: "Deep Scan", goal: "Negotiate" });
    const m = buildModel(mp);
    const summary = analysisPipelineSummary(mp, m, report);
    expect(m.evidenceCount).toBeGreaterThan(0);
    expect(summary.sourceCount).toBe(1);
    expect(summary.evidenceCount).toBe(m.evidenceCount);
    expect(summary.categoryCount).toBeGreaterThan(0);
    expect(summary.steps[2].result).toContain(String(m.evidenceCount));
    expect(summary.steps[0].status).toBe("analyzed");
    expect(summary.steps[7].result).toContain("Negotiate");
    expect(summary.depth).toBe("Deep Scan");
  });

  it("excludes enrichment and inferred source text from behavioral coverage", () => {
    const mp = base({ sources: [
      { ...exampleSource, id: "enrichment", type: "enrichment" },
      { ...exampleSource, id: "inferred", observationType: "inferred" },
    ] });
    const m = buildModel(mp);
    const summary = analysisPipelineSummary(mp, m, report);
    expect(summary.sourceCount).toBe(0);
    expect(summary.evidenceCount).toBe(0);
    expect(summary.steps[2].status).toBe("limited");
  });

  it("renders for Quick and Full versions with the saved person's name and evidence", () => {
    const mp = base({ sources: [exampleSource] });
    const m = buildModel(mp);
    const quick = renderToStaticMarkup(createElement(AnalysisPipelinePage, { mp, model: m, report: { ...report, format: "quick" } }));
    const full = renderToStaticMarkup(createElement(AnalysisPipelinePage, { mp, model: m, report }));
    for (const html of [quick, full]) {
      expect(html).toContain('data-testid="analysis-pipeline-page"');
      expect(html).toContain("Alex Example");
      expect(html).toContain("What Mindprint scans for");
      expect(html).toContain("Source");
      expect(html).toContain("Limited evidence"); // any unsupported stage can be labeled limited
      expect(html.match(/class="ms-pipeline-step"/g)).toHaveLength(10);
    }
    expect(quick).toContain("Quick report");
    expect(full).toContain("Full report");
  });

  it("is inserted immediately between the cover and both format-specific report bodies", () => {
    const markup = readFileSync("src/routes/reports.$id.tsx", "utf8");
    const first = markup.indexOf('<section className="ms-report-page print-page');
    const pipeline = markup.indexOf("<AnalysisPipelinePage ");
    const nextBody = markup.indexOf("{quick ? <QuickReportBody ");
    expect(first).toBeGreaterThan(0);
    expect(pipeline).toBeGreaterThan(first);
    expect(nextBody).toBeGreaterThan(pipeline);
    const css = readFileSync("src/styles.css", "utf8");
    expect(css).toContain(".ms-report .ms-report-pipeline-page");
    expect(css).toMatch(/\.ms-report-pipeline-page\s*\{[\s\S]*?break-after:\s*page/);
  });
});
