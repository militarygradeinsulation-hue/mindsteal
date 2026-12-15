import { describe, expect, it } from "vitest";
import { classifyResearchHit, selectResearchDocuments, publicResearchUrl, fallbackResearchExcerpt, simplifySlugDerivedName } from "./research-attribution";

const linkedin = "https://www.linkedin.com/in/sibel-terhaar";
const name = "Sibel Terhaar", company = "Example Editorial";
const summary = "Sibel Terhaar writes for Example Editorial about community initiatives, books and public speaking. Her documented contributions include editorial articles and interviews.";
const original = {
  url: "https://www.linkedin.com/in/sibel-terhaar",
  title: "Sibel Terhaar - Author - Example Editorial | LinkedIn",
  description: "Sibel Terhaar is a motivational author and writer featured in public interviews and professional publications.",
};
const companyArticle = {
  url: "https://publisher.example.com/authors/sibel-terhaar",
  title: "Sibel Terhaar - Example Editorial author biography",
  description: summary,
  markdown: "# Sibel Terhaar at Example Editorial\n" + summary + "\nRecent releases and interviews cover public events and published work.",
};
describe("broader research attribution and safety", () => {
  it("does not let a search description establish facts absent from retrieved page text", () => {
    const hit = {
      url: "https://publisher.example.com/editorial/interview",
      title: "Interview with Sibel Terhaar",
      description: "Sibel Terhaar of Example Editorial discusses company operations.",
      markdown: "Sibel Terhaar is interviewed about writing and editorial work. " +
        "The story describes a series of published articles and practical projects, " +
        "with remarks on research, professional development and public speaking.".repeat(2),
    };
    expect(classifyResearchHit(hit, linkedin, name, company)).toBeNull();
  });

  it("does not require a third-party page to link to LinkedIn when independent name and company corroboration exists", () => {
    const doc = classifyResearchHit(companyArticle, linkedin, name, company);
    expect(doc?.attribution).toBe("name_and_company");
    expect(doc?.text).toContain("documented contributions");
    expect(fallbackResearchExcerpt(doc!)).toContain("Sibel Terhaar");
  });
  it("preserves professional history that appears beyond a long public-page introduction", () => {
    const intro = "Public articles and authored posts. ".repeat(95);
    const tail = "Education: Stanford University\\nExperience: Executive Director at Police2Peace";
    const doc = classifyResearchHit({
      url: linkedin, title: "Sibel Terhaar | LinkedIn",
      markdown: intro + tail,
    }, linkedin, name, company);
    expect(doc).not.toBeNull();
    const saved = fallbackResearchExcerpt(doc!);
    expect(saved).toContain("Stanford University");
    expect(saved).toContain("Police2Peace");
    expect(saved.length).toBeGreaterThan(2200);
  });
  it("recognizes an interview URL with the full name inside a longer slug and the name in the publisher body", () => {
    const doc = classifyResearchHit({
      url: "https://podcast.example.com/episodes/meet-sibel-terhaar-and-her-career",
      title: "A conversation about publishing | Podcast episode",
      description: "Editorial guest",
      markdown: ("Sibel Terhaar discusses her published work and professional projects. " +
        "She describes practical challenges and lessons from authorship and speaking. ").repeat(4),
    }, linkedin, name, "");
    expect(doc).toMatchObject({ attribution: "name_and_url", evidenceClass: "page" });
  });

  it("does not promote an unrelated episode based only on a name in search snippets or path", () => {
    const doc = classifyResearchHit({
      url: "https://podcast.example.com/episodes/sibel-terhaar-story",
      title: "A working conversation | Podcast episode",
      description: "Sibel Terhaar, guest speaker",
      markdown: ("The professional interview features entirely different speakers, " +
        "and discusses unrelated projects and news. ").repeat(4),
    }, linkedin, name, "");
    expect(doc).toBeNull();
  });

  it("recovers an exact-name author page without employer details and labels it a lower-strength URL match", () => {
    const doc = classifyResearchHit(companyArticle, linkedin, name, "");
    expect(doc?.attribution).toBe("name_and_url");
    expect(doc?.score).toBeLessThan(70);
  });
  it("does not accept a similarly named editorial slug as the same person", () => {
    const near = { ...companyArticle, url: "https://publisher.example.com/authors/sibel-terhaard" };
    expect(classifyResearchHit(near, linkedin, name, "")).toBeNull();
  });
  it("does not mistake a name-only result for attributable evidence", () => {
    const result = selectResearchDocuments([{
      url: "https://other.example.com/event", title: "Sibel Terhaar",
      description: "Sibel Terhaar spoke about a different organization and local event. " +
        "More details, interviews and a public program appear in the festival listing."
    }], linkedin, name, company);
    expect(result.analyzed).toHaveLength(0);
    expect(result.pending).toHaveLength(1);
  });
  it("uses an exact LinkedIn slug even if the public title lacks a company name", () => {
    const doc = classifyResearchHit(original, linkedin, "", "");
    expect(doc?.attribution).toBe("exact_linkedin");
  });
  it("uses explicit hyperlinks to the exact public profile rather than same-name links", () => {
    const relevant = {
      url: "https://organization.example.org/speakers",
      title: "Conference speaker information",
      markdown: "Speaker details: LinkedIn https://www.linkedin.com/in/sibel-terhaar. " +
        "The public speaker record contains conference and workshop summaries and verified links to interviews.",
    };
    const unrelated = { ...relevant, url: "https://organization.example.org/other",
      markdown: relevant.markdown.replace("sibel-terhaar", "sibel-another") };
    const selection = selectResearchDocuments([unrelated, relevant], linkedin, name, company);
    expect(selection.analyzed.map(x => x.url)).toEqual([relevant.url]);
    expect(selection.pending).toHaveLength(1);
  });
  it("prioritizes exact and profile-linked sources before name-and-company context", () => {
    const selection = selectResearchDocuments([companyArticle, original], linkedin, name, company);
    expect(selection.analyzed.map(x => x.attribution)).toEqual(["exact_linkedin", "name_and_company"]);
  });
  it("rejects localhost, metadata endpoints, credentials and javascript URLs", () => {
    for (const url of [
      "http://127.0.0.1/", "http://169.254.169.254/latest", "http://localhost:3000",
      "https://user:password@example.com/profile", "javascript:alert(1)", "http://192.168.0.1",
    ]) expect(publicResearchUrl(url)).toBeNull();
  });
  it("deduplicates a publisher page and gives an honest breadth count", () => {
    const dup = { ...companyArticle, title: "Syndicated listing" };
    const result = selectResearchDocuments([companyArticle, dup, original], linkedin, name, company);
    expect(result.analyzed).toHaveLength(2);
    expect(result.checked).toBe(2);
  });
  it("accepts a name that appears as part of a longer URL path segment, not just an exact segment match", () => {
    const authorPage = {
      url: "https://publisher.example.com/authors/sibel-terhaar-phd",
      title: "Sibel Terhaar - Author biography",
      markdown: "Sibel Terhaar is a published author covering community initiatives and public speaking engagements. " +
        "Recent work includes editorial pieces, interviews and ongoing contributions to regional publications.",
    };
    const doc = classifyResearchHit(authorPage, linkedin, name, "");
    expect(doc?.attribution).toBe("name_and_url");
  });
  it("recognizes additional professional-context keywords such as staff/directory pages", () => {
    const staffPage = {
      url: "https://organization.example.org/staff/sibel-terhaar",
      title: "Sibel Terhaar - Staff Directory Listing",
      markdown: "Sibel Terhaar joined the organization to lead community initiatives and has spoken at several public events, " +
        "contributing to multiple published pieces and ongoing editorial projects throughout the year.",
    };
    const doc = classifyResearchHit(staffPage, linkedin, name, "");
    expect(doc?.attribution).toBe("name_and_url");
  });
});
describe("simplifySlugDerivedName", () => {
  it("drops a bare middle initial that ordinary prose never includes", () => {
    expect(simplifySlugDerivedName("lisa a broderick")).toBe("lisa broderick");
  });
  it("drops a trailing professional credential", () => {
    expect(simplifySlugDerivedName("lisa broderick mba")).toBe("lisa broderick");
  });
  it("drops a middle initial and a trailing credential together", () => {
    expect(simplifySlugDerivedName("john q public esq")).toBe("john public");
  });
  it("drops a separated marketing the-prefix without splitting compact handles", () => {
    expect(simplifySlugDerivedName("the joseph toney")).toBe("joseph toney");
    expect(simplifySlugDerivedName("thejosephtoney")).toBe("thejosephtoney");
  });
  it("leaves a genuine middle name alone", () => {
    expect(simplifySlugDerivedName("lisa marie broderick")).toBe("lisa marie broderick");
  });
  it("leaves a plain two-token name alone", () => {
    expect(simplifySlugDerivedName("lisa broderick")).toBe("lisa broderick");
  });
  it("never collapses to fewer than two tokens", () => {
    expect(simplifySlugDerivedName("madonna")).toBe("madonna");
  });
});
