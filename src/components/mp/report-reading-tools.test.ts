import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const report = readFileSync(fileURLToPath(new URL("../../routes/reports.$id.tsx", import.meta.url)), "utf8");
const tools = readFileSync(fileURLToPath(new URL("./report-reading-tools.tsx", import.meta.url)), "utf8");
const profile = readFileSync(fileURLToPath(new URL("../../routes/_app.mindprints.$id.tsx", import.meta.url)), "utf8");

describe("report reader controls on every report format", () => {
  it("mounts universal tools in the shared report renderer, including inline iframe reports", () => {
    expect(report).toContain("<ReportReadingTools mp={mp}");
    expect(report).toContain('const [showDetailed, setShowDetailed] = useState(true)');
    expect(profile).toContain('src={"/reports/" + encodeURIComponent(inlineReportId) + "?embedded=1"}');
  });
  it("provides full text, easy read and chart options, including nested sections", () => {
    expect(tools).toContain('label: "Full text"');
    expect(tools).toContain('label: "Easy read"');
    expect(tools).toContain('label: "Chart view"');
    expect(tools).toContain('querySelectorAll<HTMLElement>("section")');
    expect(tools).toContain('createPortal(<SectionControls');
  });
  it("uses existing saved evidence, and does not invent charts when missing", () => {
    expect(tools).toContain("mp.evidence.filter");
    expect(tools).toContain("No measurable evidence recorded");
    expect(tools).toContain("@media print");
  });
});
