import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { reportFormat } from "./reports";

const read = (name: string) => readFileSync(new URL(name, import.meta.url), "utf8");

describe("Intel Report exhaustive view and print", () => {
  it("recognizes saved Intel versions and retains legacy full reports", () => {
    expect(reportFormat({ format: "intel" })).toBe("intel");
    expect(reportFormat({ format: "quick" })).toBe("quick");
    expect(reportFormat({ format: "full" })).toBe("full");
    expect(reportFormat({})).toBe("full");
  });
  it("exposes the third report choice on both a person and report archive", () => {
    const person = read("../../routes/_app.mindprints.$id.tsx");
    const archive = read("../../routes/_app.reports.tsx");
    expect(person).toContain('report("intel")');
    expect(archive).toContain('"intel")}>Intel Report');
    expect(archive).toContain('reportFormat(r) === "intel"');
  });
  it("includes the existing full report plus every additional insight chapter", () => {
    const source = read("../../routes/reports.$id.tsx");
    expect(source).toContain("expanded={intel && !shared}");
    for (const name of ["BrainConnectionPathPanel", "ForensicCasebookPanel", "DecisionEvidenceLabPanel", "QuickReportBody", "LanguageFingerprint", "PrioritySignals", "FrictionMap", "RiskChange", "LeadershipSignals", "ContradictionEngine", "ProofPreferences", "CoverageMatrix", "EvidenceCard"]) {
      expect(source, name).toContain(name);
    }
    expect(source).toContain("ms-intel-report");
    expect(source).toContain("IntelDetailsExpander");
  });
  it("includes each research lab subpage in the expanded view", () => {
    const casebook = read("../../components/mp/forensic-casebook-panel.tsx");
    const decision = read("../../components/mp/decision-evidence-lab-panel.tsx");
    for (const tab of ["hypotheses", "matrix", "timeline", "sources", "questions"]) {
      expect(casebook).toContain('expanded || activeTab === "' + tab + '"');
    }
    for (const tab of ["Hypothesis stress test", "Decision ledger", "Source independence", "Missing evidence"]) {
      expect(decision).toContain('expanded || tab === "' + tab + '"');
    }
  });
  it("renders every Why explanation and its contradicting evidence inline", () => {
    const kit = read("../../components/mp/kit.tsx");
    expect(kit).toContain("IntelReportCtx");
    expect(kit).toContain("claim.evidence.map");
    expect(kit).toContain("claim.contradicting.map");
    expect(kit).toContain("Evidence support:");
  });
  it("keeps native visual printing and a separately labeled text-only PDF fallback", () => {
    const source = read("../../routes/reports.$id.tsx");
    const css = read("../../styles.css");
    expect(source).toContain("Open Browser Print View");
    expect(source).toContain("Save Visual PDF / Print");
    expect(source).toContain("Text-only PDF (no charts)");
    expect(source).toContain("saveVisualPdf");
    expect(source).toContain("printPage");
    expect(css).toContain(".ms-intel-report .ms-intel-why");
    expect(css).toContain("@media print");
  });
});
