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
  it("does not spend page reads on unreadable LinkedIn posts but keeps their search preview", async () => {
    const requested: string[] = [];
    const posts: ResearchHit[] = Array.from({ length: 20 }, (_, i) => ({
      url: "https://www.linkedin.com/posts/amy-termarsch_update-activity-" + (7400000000000000000 + i),
      title: "Amy TerMarsch posted on LinkedIn", description: "Amy TerMarsch shares an Amy Elizabeth Designs project update with clients and partners.",
    }));
    const out = await triagePublicSources({
      hits: [...posts, hit({ markdown: undefined })], linkedinUrl: linkedin, name, company: employer,
      retrieve: async url => { requested.push(url); return page; },
      skipRetrieval: url => url.includes("linkedin.com/posts/"), budget: 20,
    });
    expect(requested).toEqual(["https://portfolio.example.com/team/amy-termarsch"]);
    expect(out.retrieved).toBe(1);
    expect(out.attempted).toBe(1);
    expect(out.searchExcerpts).toBeGreaterThan(0);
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
  it("keeps an exact LinkedIn search excerpt as factual evidence when the page fetch is blocked", async () => {
    const exactSnippet: ResearchHit = {
      url: linkedin,
      title: "Amy TerMarsch - Founder & Designer @ Amy Elizabeth Designs",
      description: "Amy TerMarsch is the founder and principal designer at Amy Elizabeth Designs, working across residential interiors and client design projects.",
    };
    const out = await triagePublicSources({
      hits: [exactSnippet], linkedinUrl: linkedin, name, company: employer,
      retrieve: async () => null,
    });
    expect(out.accepted).toHaveLength(1);
    expect(out.accepted[0]).toMatchObject({ attribution: "exact_linkedin", evidenceClass: "search_excerpt" });
    expect(out.accepted[0].text).toContain("Founder & Designer");
    expect(out.searchExcerpts).toBe(1);
    expect(out.retrieved).toBe(0);
    expect(out.inaccessible).toBe(1);
  });

  it("keeps exact-account LinkedIn post search excerpts when the post page is blocked", async () => {
    const post: ResearchHit = {
      url: "https://www.linkedin.com/posts/amy-termarsch_manufacturing-ai-activity-123",
      title: "Design Operations Update | Amy TerMarsch posted",
      description: "Amy TerMarsch shares how her team evaluates projects and client design tradeoffs at Amy Elizabeth Designs.",
    };
    const out = await triagePublicSources({
      hits: [post], linkedinUrl: linkedin, name, company: employer,
      retrieve: async () => null,
    });
    expect(out.accepted).toHaveLength(1);
    expect(out.accepted[0]).toMatchObject({ attribution: "linkedin_post", evidenceClass: "search_excerpt" });
    expect(out.searchExcerpts).toBe(1);
  });

  it("retains a short third-party factual snippet after exact profile identity is confirmed", async () => {
    const exact: ResearchHit = {
      url: linkedin,
      title: "Amy TerMarsch - Founder & Designer @ Amy Elizabeth Designs",
      description: "Amy TerMarsch is founder of Amy Elizabeth Designs.",
    };
    const directory: ResearchHit = {
      url: "https://directory.example.com/amy",
      title: "Amy Elizabeth Designs Information",
      description: "Amy TerMarsch Founder and Designer at Amy Elizabeth Designs.",
    };
    const out = await triagePublicSources({
      hits: [exact, directory], linkedinUrl: linkedin, name, company: employer,
      retrieve: async () => null,
    });
    expect(out.accepted.some(doc => doc.url.includes("directory.example.com") &&
      doc.attribution === "name_and_company" && doc.evidenceClass === "search_excerpt")).toBe(true);
  });

  it("prioritizes an exact submitted LinkedIn profile when the crawl budget is tight", async () => {
    const visited: string[] = [];
    const unrelatedFirst = Array.from({ length: 8 }, (_, i) =>
      hit({ url: "https://portfolio.example.com/team/amy-termarsch-" + i, markdown: undefined }));
    const exact = hit({ url: linkedin, title: "Amy TerMarsch - LinkedIn", markdown: undefined });
    await triagePublicSources({
      hits: [...unrelatedFirst, exact], linkedinUrl: linkedin, name, company: employer,
      budget: 1, retrieve: async url => { visited.push(url); return null; },
    });
    expect(visited).toEqual([linkedin]);
  });
  it("accepts a full-name biography when an independent exact LinkedIn listing corroborates the name", async () => {
    const bioText = ("Amy TerMarsch has described her professional design projects and work history. ").repeat(4);
    const result = await triagePublicSources({
      hits: [
        hit({ url: linkedin, title: "Amy TerMarsch - LinkedIn", markdown: undefined }),
        hit({ url: "https://portfolio.example.com/bio/amy-termarsch",
          title: "Amy TerMarsch professional biography", description: "Amy TerMarsch's professional bio",
          markdown: bioText }),
      ],
      linkedinUrl: linkedin, name, company: "",
      retrieve: async () => null,
    });
    expect(result.accepted).toHaveLength(2);
    expect(result.accepted.some(doc => doc.attribution === "name_and_url" && doc.evidenceClass === "page")).toBe(true);
    expect(result.accepted.some(doc => doc.attribution === "exact_linkedin" && doc.evidenceClass === "search_excerpt")).toBe(true);
  });
  it("keeps a same-name biography in review when exact profile identity is not corroborated", async () => {
    const bioText = ("Amy TerMarsch has described her professional design projects and work history. ").repeat(4);
    const result = await triagePublicSources({
      hits: [hit({ url: "https://portfolio.example.com/bio/amy-termarsch",
        title: "Amy TerMarsch professional biography", markdown: bioText })],
      linkedinUrl: linkedin, name, company: "", retrieve: async () => null,
    });
    expect(result.accepted).toHaveLength(0);
    expect(result.review).toHaveLength(1);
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
