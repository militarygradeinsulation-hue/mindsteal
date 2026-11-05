import { describe, expect, it } from "vitest";
import { reportSectionLinks } from "./web-report-navigator";

describe("web report navigation", () => {
  it("shows the evidence-expanded triangulation destination in every report format", () => {
    for (const [intel, quick] of [[false,true],[false,false],[true,false]] as const) {
      const links = reportSectionLinks(intel,quick,true,true);
      expect(links.filter(s => s.id === "mp-report-triangulation")).toHaveLength(1);
      expect(new Set(links.map(s => s.id)).size).toBe(links.length);
    }
  });
  it("does not offer anchors to dossier, evidence charts or appendix when they are not rendered", () => {
    const links = reportSectionLinks(false,true,false,false);
    expect(links.some(s => s.id === "mp-report-dossier")).toBe(false);
    expect(links.some(s => s.id === "mp-report-appendix")).toBe(false);
    expect(links.some(s => s.id === "mp-report-quick")).toBe(true);
  });
  it("retains the forensic, business and source sections on complete Intel reports", () => {
    const links = reportSectionLinks(true,false,true,true);
    for (const id of ["mp-report-dossier","mp-report-casebook","mp-report-decision-lab","mp-report-triangulation","mp-report-trust","mp-report-why","mp-report-appendix"]) {
      expect(links.map(s => s.id)).toContain(id);
    }
  });
});
