import { describe, expect, it } from "vitest";
import { exactProfileName, fullProfileName, sourceTextForExtraction } from "./linkedin-profile-evidence";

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

  it("rebuilds a shortened signed-out surname only from the submitted handle", () => {
    expect(fullProfileName("Joseph T.", "thejosephtoney")).toBe("Joseph Toney");
    expect(fullProfileName("Joseph T.", "josephtoney")).toBe("Joseph Toney");
    expect(fullProfileName("Jane E.", "jane-example-1a2b3c4d")).toBe("Jane Example");
    expect(fullProfileName("Joseph T.", "jtoney")).toBe("");
    expect(fullProfileName("Joseph T.", "josephmahoney")).toBe("");
    expect(fullProfileName("Joseph T.", "bigjosephtoney")).toBe("");
    expect(fullProfileName("Jane Example", "whatever")).toBe("Jane Example");
  });

  it("retains the middle of a long exact profile within the existing 24k bound", () => {
    const text = "A".repeat(8000) + "Education: Example University" + "B".repeat(20000);
    const profile = sourceTextForExtraction(text, "exact_linkedin");
    expect(profile).toContain("Education: Example University");
    expect(profile).toHaveLength(24000);
    expect(sourceTextForExtraction(text, "name_and_company")).toHaveLength(10434);
  });
});
