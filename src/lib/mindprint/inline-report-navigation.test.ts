import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const profile = readFileSync(new URL("../../routes/_app.mindprints.$id.tsx", import.meta.url), "utf8");
const report = readFileSync(new URL("../../routes/reports.$id.tsx", import.meta.url), "utf8");

describe("Person dashboard report preview", () => {
  it("keeps generated Quick, Full and Intel reports in their person's dashboard", () => {
    expect(profile).toContain('setInlineFormat(format)');
    expect(profile).toContain('setInlineReportId(rid)');
    expect(profile).toContain('onClick={() => report("quick")}');
    expect(profile).toContain('onClick={() => report("full")}');
    expect(profile).toContain('onClick={() => report("intel")}');
  });

  it("offers a contained viewer and explicit full-page expansion", () => {
    expect(profile).toContain('<ReportDocument key={inlineReportId} id={inlineReportId} inline />');
    expect(profile).not.toContain('<iframe key={inlineReportId}');
    expect(profile).toContain('Expand report');
    expect(profile).toContain('Close preview');
    expect(profile).toContain('to="/reports/$id" params={{ id: inlineReportId }}');
  });

  it("hides standalone toolbar only for embedded reports", () => {
    expect(report).toContain('get("embedded") === "1"');
    expect(report).toContain('embedded && "hidden"');
    expect(report).toContain('inline = false');
  });
});
