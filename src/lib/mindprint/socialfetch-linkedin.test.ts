import { afterEach, describe, expect, it, vi } from "vitest";
import { lookupSocialFetchLinkedIn, projectSocialFetchProfile } from "./socialfetch-linkedin.server";
import { mergeStructuredSocialFetch, type AutofillResult } from "./autofill.functions";
import { fromEnrichment } from "./public-report";

const url = "https://www.linkedin.com/in/alex-example/";
const canonical = "https://www.linkedin.com/in/alex-example";
const profile = {
  lookupStatus: "found",
  profile: {
    handle: "alex-example", profileUrl: url, entityId: "ACoAAA1",
    fullName: "Alex Example", headline: "CEO and Founder",
    summary: "I help technical teams make better decisions and deliver useful products.",
    profilePictureUrl: "https://media.licdn.com/dms/image/test",
    currentPositions: [{ title: "CEO", organizationName: "Example Ventures" }],
    positions: [{ title: "CEO", organizationName: "Example Ventures", start: { year: 2021 } }],
    education: [{ schoolName: "Public University", degreeName: "BA", fieldOfStudy: "History", end: { year: 2014 } }],
    certifications: [{ title: "Applied Analytics", authority: "Training Institute" }],
    skills: [{ name: "Leadership" },{ name:"Strategy" }],
    publications: [{ title: "Better Decisions", publisher: "Publisher House" }],
  },
};
const employment = { employmentHistory: { employmentHistory: [{ title:"VP of Product",organizationName:"Previous Company",start:{year:2015},end:{year:2020} }] } };
const posts = { activities: [
  { url:"https://www.linkedin.com/posts/alex-example_launch-123",
    author:{entityId:"ACoAAA1"}, text:"We worked together to make the product simpler. Here are the outcomes our customer team measured and learned." },
  { url:"https://www.linkedin.com/posts/another-person_launch-456",
    author:{entityId:"SOMEONE_ELSE"}, text:"This is somebody else's post and it must never become Alex's authored text." },
]};
const comments = { comments: [{ comment: {
  author: { entityId: "ACoAAA1", url }, permalink: "https://www.linkedin.com/feed/update/urn:li:activity:123",
  comment: "Our team learned that customers want clear communication, and we changed our approach accordingly.",
} }] };
const recommendations = { recommendations: {
  received: [{ text:"They were an excellent teammate and I recommend their work.",caption:"Former colleague" }],
  given: [{ text:"I recommend this leader for their collaborative work.",caption:"Colleague" }],
}};

const originalFetch = globalThis.fetch;
const previousKey = process.env["SOCIALFETCH_API_KEY"];
afterEach(() => {
  globalThis.fetch = originalFetch;
  if (previousKey === undefined) delete process.env["SOCIALFETCH_API_KEY"];
  else process.env["SOCIALFETCH_API_KEY"] = previousKey;
});

describe("Social Fetch structured LinkedIn connector", () => {
  it("extracts profile photo, roles, education, skills, certifications, publications, posts, comments, and recommendations", () => {
    const item = projectSocialFetchProfile(url,profile,{employment,posts,comments,recommendations});
    expect(item?.name).toBe("Alex Example");
    expect(item?.company).toBe("Example Ventures");
    expect(item?.photoUrl).toContain("licdn.com");
    expect(item?.dossier.education[0].school).toBe("Public University");
    expect(item?.dossier.education[0].detail).toContain("History");
    expect(item?.dossier.career.some(x => x.organization === "Previous Company")).toBe(true);
    expect(item?.sources[0].kind).toBe("linkedin_connector");
    expect(item?.sources[0].excerpts.join(" ")).toContain("Applied Analytics");
    expect(item?.sources[0].excerpts.join(" ")).toContain("Better Decisions");
    expect(item?.sources[0].excerpts.join(" ")).toContain("Leadership");
    expect(item?.sources[0].excerpts.join(" ")).toContain("third-party statements");
    expect(item?.sources.filter(s => s.kind === "linkedin_post")).toHaveLength(2);
    expect(item?.posts).toHaveLength(1);
    expect(item?.sources.some(s => s.title.includes("somebody else's"))).toBe(false);
  });
  it("rejects a provider profile that resolves to another LinkedIn identity", () => {
    expect(projectSocialFetchProfile(url,{...profile,profile:{...profile.profile,handle:"different-user"}})).toBeNull();
    expect(projectSocialFetchProfile(url,{...profile,profile:{...profile.profile,profileUrl:"https://www.linkedin.com/in/other-name"}})).toBeNull();
  });
  it("merges structured data with a separate Firecrawl professional page and preserves factual background", () => {
    const item = projectSocialFetchProfile(url,profile,{employment,posts,comments,recommendations})!;
    const existing: AutofillResult = { ok:true, name:"Alex Example",role:"",company:"",headline:"",about:"",posts:[],
      sources:[{ url:"https://conference.example/alex-example",title:"Speaker bio",kind:"company_bio",excerpts:["Alex Example spoke at a conference about business collaboration and delivery of projects."] }],
      searched:1,dossier:null,photoUrl:null };
    const merged = mergeStructuredSocialFetch(existing,item);
    expect(merged.sources.some(s => s.url.includes("conference.example"))).toBe(true);
    expect(merged.sources.some(s => s.kind === "linkedin_connector")).toBe(true);
    expect(merged.dossier?.education[0].school).toBe("Public University");
    const mp = fromEnrichment(canonical, merged, "2026-11-04T00:00:00Z");
    expect(mp.sources.some(s => s.type === "linkedin_connector" && s.observationType === "observed")).toBe(true);
    expect(mp.sources.some(s => s.type === "linkedin_post")).toBe(true);
  });
  it("works without a key and never attempts network requests", async () => {
    delete process.env["SOCIALFETCH_API_KEY"];
    const mock = vi.fn();
    globalThis.fetch = mock as unknown as typeof fetch;
    const result = await lookupSocialFetchLinkedIn("https://www.linkedin.com/in/unconfigured-profile-3901");
    expect(result.stats.status).toBe("disabled");
    expect(mock).not.toHaveBeenCalled();
  });
  it("uses server-side API key header and bounded documented endpoints", async () => {
    process.env["SOCIALFETCH_API_KEY"] = "sfk_mock_test_secret";
    const urls: string[] = [];
    const mock = vi.fn(async (urlArg: string | URL, init: RequestInit) => {
      const endpoint = String(urlArg); urls.push(endpoint);
      expect(endpoint.startsWith("https://api.socialfetch.dev/v2/linkedin/")).toBe(true);
      expect(new Headers(init.headers).get("x-api-key")).toBe("sfk_mock_test_secret");
      const data = endpoint.includes("/profiles?") ? {...profile,profile:{...profile.profile,handle:"tester-unique-2026",profileUrl:"https://www.linkedin.com/in/tester-unique-2026"}} :
        endpoint.endsWith("/posts") ? posts : endpoint.endsWith("/comments") ? comments :
        endpoint.endsWith("/recommendations") ? recommendations : employment;
      return {ok:true,status:200,text:async()=>JSON.stringify({data,meta:{creditsCharged:3}})};
    });
    globalThis.fetch = mock as unknown as typeof fetch;
    const result = await lookupSocialFetchLinkedIn("https://www.linkedin.com/in/tester-unique-2026");
    expect(result.stats.status).toBe("found");
    expect(result.stats.calls).toBe(5);
    expect(result.stats.creditsCharged).toBe(15);
    expect(urls.some(s => s.endsWith("/recommendations"))).toBe(true);
    expect(urls.some(s => s.endsWith("/employment-history"))).toBe(true);
  });
});
