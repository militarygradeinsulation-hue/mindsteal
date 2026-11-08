import { describe, expect, it } from "vitest";
import { exactProfileName, sourceTextForExtraction } from "./linkedin-profile-evidence";

describe("exact LinkedIn profile evidence", () => {
  it("uses only the exact page's displayed title or main heading for identity", () => {
    expect(exactProfileName("Jane Example - Operations Director | LinkedIn")).toBe("Jane Example");
    expect(exactProfileName("", "Title: Jane Example - Acme | LinkedIn\n# Experience")).toBe("Jane Example");
    expect(exactProfileName("", "Join now · Sign in\n# Jane Example\nExperience")).toBe("Jane Example");
    expect(exactProfileName("", "Jane Example\n============\nBiography")).toBe("Jane Example");
    expect(exactProfileName("", "thejaneexample\nAn unrelated paragraph mentions Jane Example.")).toBe("");
    expect(exactProfileName("LinkedIn Login, Sign in | LinkedIn", "# Sign in\nJoin LinkedIn to see this profile")).toBe("");
    expect(exactProfileName("", "# People also viewed\nJane Example")).toBe("");
    for (const title of ["Access Denied", "Just a moment", "Too Many Requests", "Service Unavailable"]) {
      expect(exactProfileName(title)).toBe("");
    }
  });

  it("accepts exact LinkedIn names with verified professional credentials", () => {
    // Actual public title shape from the Nidal Hamida scan that was rejected.
    expect(exactProfileName("Nidal Hamida, AIA - Crafting spaces that transform the way ..."))
      .toBe("Nidal Hamida");
    expect(exactProfileName("Nidal Hamida, AIA | LinkedIn")).toBe("Nidal Hamida");
    expect(exactProfileName("", "Title: Nidal Hamida, AIA - Hamida Architects | LinkedIn\n# Experience"))
      .toBe("Nidal Hamida");
    expect(exactProfileName("Nidal Hamida, AIA, NCARB - Principal Architect"))
      .toBe("Nidal Hamida");
    expect(exactProfileName("Morgan Chen, Ph.D. - University Profile")).toBe("Morgan Chen");
    expect(exactProfileName("Jane Example, MBA, CPA - Finance Leader")).toBe("Jane Example");
    // Do not treat a place name or arbitrary suffix as a person's identity.
    expect(exactProfileName("Los Angeles, CA - Architecture")).toBe("");
    expect(exactProfileName("Nidal Hamida, Other Person - LinkedIn")).toBe("");
  });

  it("retains the middle of a long exact profile within the existing 24k bound", () => {
    const text = "A".repeat(8000) + "Education: Example University" + "B".repeat(20000);
    const profile = sourceTextForExtraction(text, "exact_linkedin");
    expect(profile).toContain("Education: Example University");
    expect(profile).toHaveLength(24000);
    expect(sourceTextForExtraction(text, "name_and_company")).toHaveLength(10434);
  });
});
