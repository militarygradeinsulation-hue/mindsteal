import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
const source = readFileSync(new URL("../src/components/mp/forensic-casebook-panel.tsx", import.meta.url), "utf8");
describe("mobile evidence matrix", () => {
  it("uses stacked evidence cards below the desktop breakpoint", () => {
    expect(source).toContain('aria-label="Evidence matrix mobile cards"');
    expect(source).toContain('className="space-y-3 md:hidden"');
    expect(source).toContain('className="hidden min-w-0 overflow-x-auto rounded border border-line md:block"');
  });
  it("keeps every competing hypothesis and the source excerpt visible", () => {
    expect(source).toContain('Read cited excerpt');
    expect(source).toContain('data.hypotheses.map(h => <div');
    expect(source).toContain('fitLabel[row.fits[h.id]]');
    expect(source).toContain('break-words');
  });
});
