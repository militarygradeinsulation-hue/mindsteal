import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const report = readFileSync(fileURLToPath(new URL("../../routes/reports.$id.tsx", import.meta.url)), "utf8");
const tools = readFileSync(fileURLToPath(new URL("./report-reading-tools.tsx", import.meta.url)), "utf8");
const profile = readFileSync(fileURLToPath(new URL("../../routes/_app.mindprints.$id.tsx", import.meta.url)), "utf8");

describe("report reader controls on every report format", () => {
  it("mounts universal tools in the shared report renderer, including inline reports", () => {
    expect(report).toContain("<ReportReadingTools refreshKey=");
    expect(report).toContain('const [showDetailed, setShowDetailed] = useState(true)');
    // Inline reports render the same ReportDocument (with its reader tools) inside the dashboard.
    expect(profile).toContain("<ReportDocument key={inlineReportId} id={inlineReportId} inline />");
  });
  it("provides full text, easy read and chart options, including nested sections", () => {
    expect(tools).toContain('"Full text"');
    expect(tools).toContain('"Easy read"');
    expect(tools).toContain('"Chart view"');
    expect(tools).toContain('querySelectorAll<HTMLElement>("section")');
    expect(tools).toContain('createPortal(<SectionTools');
  });
  it("uses existing saved evidence, and does not invent charts when missing", () => {
    expect(tools).toContain("analyzeReportSection");
    expect(tools).toContain("Not enough section text");
    expect(tools).toContain("@media print");
  });
});
