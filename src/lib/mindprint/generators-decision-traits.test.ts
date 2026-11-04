import { describe, expect, it } from "vitest";
import type { Model } from "./model";
import { leansImplementationFocused, leansRiskManaged } from "./generators";

const model = (risk: string, impl: string) => ({
  decisionTraits: [
    { label: "Risk posture", value: risk },
    { label: "Implementation concern", value: impl },
  ],
}) as unknown as Model;

describe("generators read current decision-trait wording", () => {
  it("treats a likely or possible risk-managed lean as cautious", () => {
    expect(leansRiskManaged(model("Likely risk-managed", "Not observed"))).toBe(true);
    expect(leansRiskManaged(model("Possible risk-managed", "Not observed"))).toBe(true);
  });
  it("does not adapt for experiment-led, mixed or unobserved risk posture", () => {
    expect(leansRiskManaged(model("Likely experiment-led", ""))).toBe(false);
    expect(leansRiskManaged(model("Mixed / context-dependent", ""))).toBe(false);
    expect(leansRiskManaged(model("Not observed", ""))).toBe(false);
  });
  it("detects an implementation-focused lean but not vision-first", () => {
    expect(leansImplementationFocused(model("", "Possible implementation-focused"))).toBe(true);
    expect(leansImplementationFocused(model("", "Likely vision-first"))).toBe(false);
    expect(leansImplementationFocused(model("", "Not observed"))).toBe(false);
  });
});
