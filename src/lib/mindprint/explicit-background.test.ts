import { describe, expect, it } from "vitest";
import type { ResearchDocument } from "./research-attribution";
import { evidenceOnlyDossier, explicitProfessionalBackground } from "./explicit-background";

const source = (text: string, attribution: ResearchDocument["attribution"] = "name_and_company"): ResearchDocument =>
  ({ url: "https://example.org/team/jane-smith", title: "Jane Smith - team", text, attribution, score: 70 });

describe("explicit, provenance-backed career and education fallback", () => {
  it("extracts explicitly labelled fields and source URLs when AI is unavailable", () => {
    const items = explicitProfessionalBackground([source(
      "Jane Smith | Example Labs\\nEducation: Example University\\nExperience: VP Engineering at Example Labs"
    )]);
    expect(items.education).toEqual([{ school: "Example University", detail: "", years: "", sourceUrl: "https://example.org/team/jane-smith" }]);
    expect(items.career).toEqual([{ title: "VP Engineering", organization: "Example Labs", years: "", sourceUrl: "https://example.org/team/jane-smith" }]);
  });

  it("does not guess schools or jobs from adjacent copy, snippets, or generic mentions", () => {
    const items = explicitProfessionalBackground([source(
      "Jane Smith graduated from a university and has worked at several companies.\\nEducation\\nExample University\\nExperience\\nVP at Example Labs"
    )]);
    expect(items.education).toEqual([]);
    expect(items.career).toEqual([]);
  });

  it("deduplicates field-labelled facts and does not invent a personality analysis", () => {
    const doc = source("Education: Example University\\nEducation: Example University");
    const d = evidenceOnlyDossier([doc], "https://www.linkedin.com/in/jane-smith");
    expect(d.education).toHaveLength(1);
    expect(d.career).toHaveLength(0);
    expect(d.inferences).toEqual([]);
    expect(d.mbti).toBeNull();
    expect(d.sources[0].url).toBe(doc.url);
  });
});
