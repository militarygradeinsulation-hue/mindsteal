import { describe, expect, it } from "vitest";
import { statedSpan, roleSpans, matchRoleSpan, publishedDate, isPageBoilerplate, isNavigationRun, inPublisherSection, isSkillList } from "./trail-dating";
import { personDataBrokerUrl } from "./identity-resolution";
import { buildLifeTrail } from "./life-trail";
import { chartDate, dateLabel } from "./date-reconstruction";
import { buildArc } from "./trail-arc";
import { zonesFor } from "./brain-zones";
import { savedResearchFlow } from "./research-flow";
import type { Mindprint, SourceDocument, EvidenceRecord } from "./types";

// Invented person and organizations. Never use a real profile as a fixture.
const profileText = `experienced president of a regional supply firm.

# Dana Marlow

## Employment History

### [Northwind Supply Company](https://example.org/company/northwind)

- 1998-06 - now: president
  - **Tenure**: 340 months

### [Riverside Relief Chapter](https://example.org/company/riverside)

- 2025-08 - now: relief board member

### [Harbor Food Bank](https://example.org/company/harbor)

- 2024-10 - now: board member
- 2016-10 - 2024-09: executive board member
- 2016-10 - 2019-09: board chair

## Education

- State University: master of business administration (mba) (1992 - 1996)

## Skills

account management, b2b, contract negotiation, customer service, marketing strategy
`;
const page = (title: string, day: string, desc: string) => `${title} - Example Business Journal
About
Direct Connect
Newsletter
Contact
Sponsor
News
Features
Video
## ${title}
${day}
${desc}
### About Example Business Journal
Example Business Journal is a daily publication. We invite you to learn more about how to expose your business to others in the community.
Example Business Journal About / Contact / Sponsor / Newsletter
Copyright 2026 Example Business Journal. All rights reserved.`;
const src = (id: string, type: SourceDocument["type"], name: string, url: string, text: string): SourceDocument => ({ id, type, name, url, text, date: "2026-12-15", observationType: "observed", reliability: .8 });
const sources = [
  src("p", "linkedin_manual", "Public LinkedIn profile", "linkedin.com/in/dana-example-1", profileText),
  src("broker", "company_bio", "Dana Marlow Email", "https://rocketreach.co/dana-example-email_1", "Board Chair @ Harbor Food Bank (October 2016 - September 2019)"),
  src("v1", "company_bio", "Dana Marlow on Family Business", "https://example.org/video/2017/09/dana-family-business", page("Dana Marlow on Being a Family Business", "Monday, September 25th, 2017", "Northwind Supply Company President Dana Marlow talks about the importance of being a family business.")),
];
const ev = (i: number, sourceId: string, category: EvidenceRecord["category"], rawExcerpt: string): EvidenceRecord => ({ id: "e" + i, sourceId, sourceType: "company_bio", sourceName: sourceId, date: "2026-12-15", rawExcerpt, normalizedSignal: rawExcerpt, signals: [], category, weight: .5, recencyWeight: 1, confidence: .6, observationType: "observed", sourceReliability: .8 });
const li = "https://www.linkedin.com/in/dana-example-1";
const mp = {
  id: "mp_dana", createdAt: "2026-12-15T00:00:00Z", updatedAt: "2026-12-15T00:00:00Z",
  subject: { name: "Dana Marlow", company: "Northwind Supply Company", role: "President", headline: "President, Northwind Supply Company", linkedinUrl: "linkedin.com/in/dana-example-1" },
  dossier: { career: [
    { organization: "Northwind Supply Company", sourceUrl: li, title: "President", years: "June 1998–present" },
    { organization: "Harbor Food Bank", sourceUrl: li, title: "Board chair", years: "October 2016–September 2019" },
    { organization: "Harbor Food Bank", sourceUrl: li, title: "Executive board member", years: "October 2016–September 2024" },
  ], education: [{ school: "State University", detail: "", sourceUrl: li, years: "1992–1996" }] },
  evidence: [
    ev(0, "v1", "decision", "Dana Marlow on Being a Family Business - Example Business Journal About Direct Connect Newsletter Contact Sponsor News Features Video"),
    ev(1, "v1", "leadership", "We invite you to learn more about how to expose your business to others in the community."),
    ev(2, "v1", "decision", "Example Business Journal About / Contact / Sponsor / Newsletter"),
    ev(3, "p", "execution", "account management, b2b, contract negotiation, customer service, marketing strategy"),
  ],
  sources,
} as unknown as Mindprint;

describe("dating records from the saved materials themselves", () => {
  it("reads the date ranges people and profile records actually write", () => {
    expect(statedSpan("(October 2016 - September 2019)")).toMatchObject({ start: "2016-10", end: "2019-09", open: false });
    expect(statedSpan("June 1996 – Present")).toMatchObject({ start: "1996-06", open: true });
    expect(statedSpan("2016-10 - 2024-09")).toMatchObject({ start: "2016-10", end: "2024-09" });
    expect(statedSpan("1992 - 1996")).toMatchObject({ start: "1992", end: "1996" });
    expect(statedSpan("revenue target 2024 - 2026")).toBeUndefined();
    expect(statedSpan("2030 - 2031")).toBeUndefined();
  });
  it("reads dated role lines under their organization and matches the most specific title", () => {
    const spans = roleSpans(mp);
    expect(spans.map((s) => s.title + "@" + s.org + ":" + s.start)).toEqual(expect.arrayContaining(["president@Northwind Supply Company:1998-06", "board chair@Harbor Food Bank:2016-10", "mba)@State University:1992".replace("mba)", "master of business administration (mba)")]));
    expect(matchRoleSpan("Executive board member at Harbor Food Bank", spans).spans.map((s) => s.title)).toEqual(["executive board member"]);
    expect(matchRoleSpan("Board member at Riverside Relief Chapter", spans, "Board member").spans[0]?.title).toBe("relief board member");
    expect(matchRoleSpan("President at Another Company", spans).spans).toEqual([]);
  });
  it("uses a page's own publication date, never its capture date", () => {
    expect(publishedDate(sources[2])).toEqual({ date: "2017-09-25", quote: "Monday, September 25th, 2017" });
    expect(publishedDate(src("u", "article", "u", "https://example.org/news/2018/02/item", "No dateline here."))?.date).toBe("2018-02");
    expect(publishedDate(src("n", "article", "n", "https://example.org/item", "No dateline here."))).toBeUndefined();
  });
  it("recognizes page furniture and contact-data brokers", () => {
    expect(isNavigationRun("Title - Journal About Direct Connect Newsletter Contact Sponsor News Features Video")).toBe(true);
    expect(isPageBoilerplate("Journal About / Contact / Sponsor / Newsletter")).toBe(true);
    expect(isPageBoilerplate("We changed the plan because costs rose.")).toBe(false);
    expect(inPublisherSection(sources[2].text, "We invite you to learn more about how to expose your business", "Dana Marlow")).toBe(true);
    expect(isSkillList("account management, b2b, contract negotiation, customer service, marketing strategy")).toBe(true);
    expect(personDataBrokerUrl("rocketreach.co/dana-example")).toBe(true);
    expect(personDataBrokerUrl("https://growjo.com/employee/x")).toBe(true);
    expect(personDataBrokerUrl("https://www.apollo.com/leadership")).toBe(false);
  });
  it("places every role, education entry and dated appearance on the trail with its method", () => {
    const rows = buildLifeTrail(mp, []);
    const line = (t: string) => rows.find((r) => r.title.toLowerCase() === t.toLowerCase());
    expect(rows.every((r) => chartDate(r))).toBe(true);
    expect(dateLabel(line("Board chair")!)).toBe("Oct 2016 – Sep 2019 (matched dated role)");
    expect(dateLabel(line("Relief board member")!)).toBe("Aug 2025 – present (stated in record)");
    expect(dateLabel(line("Board member")!)).toBe("Oct 2024 – present (stated in record)");
    expect(line("Dana Marlow on Being a Family Business")).toMatchObject({ dateResolution: { kind: "said-on", saidOn: "2017-09-25" } });
    expect(dateLabel(line("Dana Marlow on Being a Family Business")!)).toBe("Published Sep 25, 2017");
    // Menus, publisher blurbs, skills fields and broker pages never become events.
    expect(rows.some((r) => /Direct Connect|invite you|account management|rocketreach/i.test(r.detail + r.source + (r.url ?? "")))).toBe(false);
  });
  it("draws the arc from roles and events and asks about long gaps", () => {
    const arc = buildArc(buildLifeTrail(mp, []), new Date("2026-12-15T12:00:00Z"));
    expect(arc.min).toBe(1992);
    expect(arc.spans.find((s) => s.title === "Board chair")).toMatchObject({ open: false });
    const at = (t: number) => arc.overall[Math.round(((t - arc.min) / (arc.max - arc.min)) * (arc.times.length - 1))];
    expect(at(2018)).toBeGreaterThan(at(2010));
    expect(arc.keys.some((k) => k.edge === "end" && k.title === "Board chair")).toBe(true);
    expect(arc.gaps[0]?.question).toMatch(/No dated record between 1998 and 2016/);
    expect(arc.undated).toEqual([]);
  });
  it("lights brain zones from the record's own words and type", () => {
    expect(zonesFor("We decided to open a second office because demand grew.", "decisions").map((z) => z.id)).toEqual(expect.arrayContaining(["decide"]));
    expect(zonesFor("Board chair at Harbor Food Bank", "history").map((z) => z.id)).toEqual(["remember", "social"]);
    expect(zonesFor("Saved page", "sources")[0].id).toBe("observe");
    const flow = savedResearchFlow({ ...mp, evidence: [ev(9, "v1", "communication", "Dana Marlow talks about the importance of being a family business.")] } as Mindprint);
    expect(flow.sources.find((s) => s.sourceKey === "saved:v1")?.zones).toEqual(expect.arrayContaining([expect.stringMatching(/^(?:speak|social|act)$/)]));
    expect(flow.sources.find((s) => s.sourceKey === "saved:v1")?.zones).not.toContain("observe");
  });
});

it("recovers a pasted three-line career entry without a dossier and leaves an empty arc unplaced",()=>{
  const saved={...sources[0],text:"Dana Marlow\nExperience\nOperations Director\nNorthwind Supply Company · Full time\nMarch 2009 to 2014 · 5 years"};
  const example={...mp,sources:[saved],dossier:undefined,evidence:[]};
  expect(roleSpans(example)).toEqual(expect.arrayContaining([expect.objectContaining({title:"Operations Director",org:"Northwind Supply Company",start:"2009-03",end:"2014"})]));
  expect(buildArc([],new Date("2026-12-15")).keys).toHaveLength(0);
  expect(buildArc([],new Date("2026-12-15")).min).toBe(0);
});
