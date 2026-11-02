import { describe, expect, it } from "vitest";
import { triagePublicSources } from "./auto-source-triage";
import type { ResearchHit } from "./research-attribution";

const linkedin = "https://www.linkedin.com/in/amy-termarsch";
const name = "Amy TerMarsch";
const employer = "Amy Elizabeth Designs";
const page = ("Amy TerMarsch works with Amy Elizabeth Designs. Her professional portfolio describes design projects, consultation, and interior design work. ").repeat(3);
const hit = (partial: Partial<ResearchHit> = {}): ResearchHit => ({
  url: "https://portfolio.example.com/team/amy-termarsch",
  title: "Amy TerMarsch | Amy Elizabeth Designs",
  description: "Professional portfolio for Amy TerMarsch",
  markdown: page,
  ...partial,
});

describe("automatic source research", () => {
  it("adds corroborated readable professional pages without a manual approval click", async () => {
    let calls = 0;
    const out = await triagePublicSources({
      hits: [hit()], linkedinUrl: linkedin, name, company: employer,
      retrieve: async () => { calls++; return null; },
    });
    expect(out.accepted).toHaveLength(1);
    expect(out.accepted[0].attribution).toBe("name_and_company");
    expect(out.review).toHaveLength(0);
    expect(calls).toBe(0);
  });
  it("fetches a relevant page missing source text then auto-attaches its corroborated body", async () => {
    const out = await triagePublicSources({
      hits: [hit({ markdown: undefined })], linkedinUrl: linkedin, name, company: employer,
      retrieve: async () => page,
    });
    expect(out.autoAdded).toBe(1);
    expect(out.retrieved).toBe(1);
    expect(out.attempted).toBe(1);
  });
  it("removes unrelated search results and inaccessible profiles from the active research list", async () => {
    const unrelated: ResearchHit = { url: "https://youtube.com/watch?v=12345", title: "Fishing rod holder", description: "How to print a kayak rack" };
    const out = await triagePublicSources({
      hits: [unrelated, hit({ markdown: undefined })], linkedinUrl: linkedin, name, company: employer,
      retrieve: async () => null,
    });
    expect(out.accepted).toHaveLength(0);
    expect(out.review).toHaveLength(0);
    expect(out.inaccessible).toBe(1);
    expect(out.excluded).toBe(2);
  });
  it("does not auto-attach only a name and unrelated company on a directory page", async () => {
    const longDirectory = hit({ title: "Company employee directory",
      markdown: page + " " + ("Hundreds of unrelated companies are in this directory. ").repeat(4) });
    const out = await triagePublicSources({
      hits: [longDirectory], linkedinUrl: linkedin, name, company: employer,
      retrieve: async () => null,
    });
    expect(out.accepted).toHaveLength(0);
    expect(out.review).toHaveLength(1);
  });
  it("does not auto-attach a same-name author page without independent corroboration", async () => {
    const other = hit({ markdown: ("Amy TerMarsch has written on home design. Additional biographies are listed. ").repeat(4),
      title: "Amy TerMarsch author profile" });
    const out = await triagePublicSources({
      hits: [other], linkedinUrl: linkedin, name, company: "",
      retrieve: async () => null,
    });
    expect(out.autoAdded).toBe(0);
    expect(out.ambiguous).toBe(1);
  });
  it("deduplicates URLs and keeps manual review bounded", async () => {
    const out = await triagePublicSources({
      hits: [hit(), hit({ url: "https://portfolio.example.com/team/amy-termarsch/" })],
      linkedinUrl: linkedin, name, company: employer, retrieve: async () => null,
    });
    expect(out.examined).toBe(1);
    expect(out.autoAdded).toBe(1);
  });
});
