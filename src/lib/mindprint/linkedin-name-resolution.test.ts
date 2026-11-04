import { describe, expect, it } from "vitest";
import { completeTruncatedName } from "./linkedin-profile-evidence";
import { simplifySlugDerivedName } from "./research-attribution";

describe("URL-only LinkedIn identity", () => {
  it("completes a logged-out truncated name from the matching handle", () => {
    expect(completeTruncatedName("Joseph T.", "thejosephtoney")).toBe("Joseph Toney");
  });
  it("refuses to complete when the handle does not match the initial", () => {
    expect(completeTruncatedName("Joseph T.", "thejosephsmith")).toBe("Joseph T.");
    expect(completeTruncatedName("Jane D.", "thejosephtoney")).toBe("Jane D.");
  });
  it("drops middle initials so authored pages match", () => {
    expect(simplifySlugDerivedName("Clayton T.C. White")).toBe("Clayton White");
  });
});
