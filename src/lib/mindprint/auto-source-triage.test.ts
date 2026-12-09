import { describe, expect, it } from "vitest";
import { triagePublicSources, prioritizeDiversePageReads } from "./auto-source-triage";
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

describe("Alex H reference: balanced professional footprint retrieval", () => {
  it("allocates scarce retrieval requests across independent publishers before repeats", () => {
    const ranked = [
      ...Array.from({ length: 12 }, (_, i) => ({ url: "https://videos.example.com/watch/" + i })),
      { url: "https://podcast.example.com/episode/one" },
      { url: "https://university.example.com/alumni/alex-h" },
      { url: "https://company.example.com/leadership/alex-h" },
      { url: "https://interview.example.com/guest/alex-h" },
    ];
    const selected = prioritizeDiversePageReads(ranked, 6);
    expect(selected).toHaveLength(6);
    expect(selected.filter(x => x.url.includes("videos.example.com"))).toHaveLength(2);
    for (const domain of ["podcast.example.com", "university.example.com", "company.example.com", "interview.example.com"]) {
      expect(selected.some(x => x.url.includes(domain))).toBe(true);
    }
  });
  it("never exceeds budget and handles repeated URLs and missing slots", () => {
    const ranked = Array.from({ length: 20 }, (_, i) => ({ url: "https://example.com/story/" + (i % 8) }));
    const selected = prioritizeDiversePageReads(ranked, 7);
    expect(selected).toHaveLength(7);
    expect(new Set(selected.map(x => x.url)).size).toBe(7);
    expect(prioritizeDiversePageReads(ranked, 0)).toHaveLength(0);
  });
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
  it("recovers two independent long-form guest pages when LinkedIn is not indexed", async () => {
    const body = ("Amy TerMarsch discussed public professional design work, client projects and team leadership during the interview. ").repeat(5);
    const candidates: ResearchHit[] = [
      {
        url: "https://interviews.example.com/episodes/meeting-amy-termarsch",
        title: "A working conversation | Podcast episode",
        description: "Featuring Amy TerMarsch",
      },
      {
        url: "https://stories.example.org/people/amy-termarsch-design-story",
        title: "Creative work and leadership: A guest story",
        description: "Amy TerMarsch joins the discussion",
      },
    ];
    const visited: string[] = [];
    const result = await triagePublicSources({
      hits: candidates, linkedinUrl: linkedin, name, company: "",
      // Distinct bodies: identical text is collapsed as mirrored content.
      retrieve: async url => { visited.push(url); return body + " Source: " + url + "."; },
    });
    expect(visited).toHaveLength(2);
    expect(result.retrieved).toBe(2);
    expect(result.accepted).toHaveLength(2);
    expect(result.accepted.every(doc => doc.evidenceClass === "page")).toBe(true);
    expect(result.accepted.every(doc => doc.attribution === "name_and_url")).toBe(true);
  });

  it("does not accept two unrelated named pages from the same publisher without corroboration", async () => {
    const body = ("Amy TerMarsch is discussed in this detailed professional podcast interview and episode. ").repeat(5);
    const candidates: ResearchHit[] = [
      { url: "https://podcasts.example.com/amy-termarsch-episode-one", title: "Episode one | Podcast", description: "Amy TerMarsch interview" },
      { url: "https://podcasts.example.com/amy-termarsch-episode-two", title: "Episode two | Podcast", description: "Amy TerMarsch interview" },
    ];
    const result = await triagePublicSources({
      hits: candidates, linkedinUrl: linkedin, name, company: "",
      retrieve: async () => body,
    });
    expect(result.accepted).toHaveLength(0);
    expect(result.ambiguous).toBe(2);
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

  it("preserves publisher diversity when one domain has many high-ranking pages", async () => {
    const samePublisher = Array.from({ length: 6 }, (_, i) => hit({
      url: "https://portfolio.example.com/research/amy-termarsch-" + i,
      title: "Amy TerMarsch | Amy Elizabeth Designs",
      markdown: ("Amy TerMarsch works with Amy Elizabeth Designs. Professional design evidence lane " + i +
        " covers projects, client decisions, operating tradeoffs, and documented work. ").repeat(3),
    }));
    const podcast = hit({
      url: "https://podcasts.apple.com/us/podcast/amy-termarsch/id123456",
      title: "Amy TerMarsch | Amy Elizabeth Designs podcast interview",
      markdown: ("Amy TerMarsch of Amy Elizabeth Designs discusses professional projects, client decisions, design work, and business operations in this interview. ").repeat(3),
    });
    const independent = hit({
      url: "https://independent.example.com/interviews/amy-termarsch",
      title: "Amy TerMarsch | Amy Elizabeth Designs interview",
      markdown: ("Amy TerMarsch of Amy Elizabeth Designs describes professional experience, project decisions, operating priorities, and client work in this independent interview. ").repeat(3),
    });
    const out = await triagePublicSources({
      hits: [...samePublisher, podcast, independent], linkedinUrl: linkedin, name, company: employer,
      maxDocs: 5, retrieve: async () => null,
    });
    const families = new Set(out.accepted.map(doc => new URL(doc.url).hostname.replace(/^www\./, "")));
    expect(families.has("podcasts.apple.com")).toBe(true);
    expect(families.has("independent.example.com")).toBe(true);
    expect(families.size).toBeGreaterThanOrEqual(3);
  });

  it("collapses mirrored long-form evidence even when copies live on different domains", async () => {
    const mirrored = ("Amy TerMarsch works with Amy Elizabeth Designs and describes professional design projects, client decisions, delivery tradeoffs, and operating priorities. ").repeat(4);
    const unique = ("Amy TerMarsch works with Amy Elizabeth Designs and discusses a separate professional interview about leadership, project scoping, client communication, and implementation. ").repeat(4);
    const out = await triagePublicSources({
      hits: [
        hit({ url: "https://first.example.com/amy-termarsch", title: "Amy TerMarsch | Amy Elizabeth Designs", markdown: mirrored }),
        hit({ url: "https://mirror.example.net/amy-termarsch", title: "Amy TerMarsch | Amy Elizabeth Designs", markdown: mirrored }),
        hit({ url: "https://third.example.org/amy-termarsch", title: "Amy TerMarsch | Amy Elizabeth Designs", markdown: unique }),
      ],
      linkedinUrl: linkedin, name, company: employer, maxDocs: 5, retrieve: async () => null,
    });
    expect(out.accepted).toHaveLength(2);
    expect(out.accepted.some(doc => doc.url.includes("third.example.org"))).toBe(true);
  });

});
