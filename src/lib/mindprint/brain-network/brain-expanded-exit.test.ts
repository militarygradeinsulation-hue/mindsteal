import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
const component = readFileSync(new URL("../../../components/mp/brain-connection-path-panel.tsx", import.meta.url), "utf8");

describe("expanded Brain exit", () => {
  it("shows an always-visible high-priority return control in expanded mode", () => {
    expect(component).toContain('{expanded && <button type="button" onClick={() => setExpanded(false)}');
    expect(component).toContain("Back to Mindprint");
    expect(component).toContain("z-[200]");
    expect(component).toContain("safe-area-inset-top");
  });
  it("still supports Escape and the original expand toggle", () => {
    expect(component).toContain('e.key === "Escape"');
    expect(component).toContain('aria-expanded={expanded}');
    expect(component).toContain('setExpanded(value => !value)');
  });
});
