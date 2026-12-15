import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
const source = readFileSync(new URL("../src/components/mp/forensic-casebook-panel.tsx", import.meta.url), "utf8");
describe("mobile evidence matrix", () => {
  it("uses stacked evidence findings at all breakpoints", () => {
    expect(source).toContain('aria-label="Evidence findings"');
    expect(source).toContain('className="space-y-3"');
    expect(source).toContain('row.excerpt');
  });
  it("keeps relevant themes and original source excerpts visible", () => {
    expect(source).toContain('row.excerpt');
    expect(source).toContain('themes.map(h => <span');
    expect(source).toContain('href={row.url}');
    expect(source).toContain('fitLabel[row.fits[h.id]]');
    expect(source).toContain('break-words');
  });
});
