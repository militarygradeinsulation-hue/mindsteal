import { describe, expect, it } from "vitest";
import type { Mindprint, SourceDocument } from "./types";
import { headlineCandidates, namesakeWeakPages, resolveIdentity } from "./identity-resolution";
import { linkedInProfileSlug } from "./public-source-discovery";
import { factsOnlyMindprint } from "./facts-only";

const EQUILAR = "Search for an Executive ## Trusted by Featured Profile # Nick Hunter Vice President, Platform Solutions & AI at Rise Growth Partners ### Nick Hunter 's Executive Work History. Nick Hunter is the Director of Technology at Composition Wealth, where he leads the firm's technological advancements and digital infrastructure development. Nick ensures that both internal and client-facing technologies are cutting-edge, secure, and efficient. He and his team were responsible for ensuring that all applications were integrated and aligned with the company's business objectives.";
const VILLAGE = "# Nick Hunter Founder and CEO at recovr Adelaide, South Australia, Australia Updated 1 month ago. Recovr aims to put the consumer first and create an affordable, accessible, personalised and convenient healthcare experience. We are able to do this by underpinning our digital and Telehealth services with technology.";

const src = (id: string, name: string, url: string, text: string): SourceDocument =>
  ({ id, type: "website", name, url, date: "2026-12-09", text, observationType: "observed", reliability: 0.7 });
const mp = (company = "", extra: SourceDocument[] = []): Mindprint => ({
  id: "m", subject: { name: "Nick Hunter", headline: "", role: "", company, linkedinUrl: "https://www.linkedin.com/in/nicholashunter47" },
  goal: "understand", depth: "full", evidence: [], createdAt: "2026-12-09", updatedAt: "2026-12-09",
  sources: [
    src("a", "Name + author page URL match (review attribution): Nick Hunter - Equilar ExecAtlas", "https://www.equilar.com/nick-hunter", EQUILAR),
    src("b", "Name + author page URL match (review attribution): Nick Hunter - Founder and CEO | Village", "https://village.do/nick-hunter", VILLAGE),
    ...extra,
  ],
} as unknown as Mindprint);

describe("identity resolution", () => {
  it("extracts role and employer from directory headlines", () => {
    const c = headlineCandidates("Nick Hunter", EQUILAR)[0]!;
    expect(c.organization).toBe("Rise Growth Partners");
    expect(c.role).toMatch(/Vice President/);
    expect(headlineCandidates("Nick Hunter", VILLAGE)[0]!.organization).toBe("recovr");
  });

  it("does not merge two namesakes when no anchor exists", () => {
    const r = resolveIdentity(mp());
    expect(r.confirmed.size).toBe(0);
    expect(r.ambiguous).toBe(true);
    expect(r.candidates.map(c => c.organization).sort()).toEqual(["Rise Growth Partners", "recovr"]);
    expect(factsOnlyMindprint(mp()).sources).toHaveLength(0);
  });

  it("keeps only the page that matches the known employer", () => {
    const r = resolveIdentity(mp("Rise Growth Partners"));
    expect([...r.confirmed]).toEqual(["a"]);
    expect([...r.rejected]).toEqual(["b"]);
    expect(factsOnlyMindprint(mp("Rise Growth Partners")).sources.map(s => s.id)).toEqual(["a"]);
  });

  it("uses the exact LinkedIn search preview headline as the anchor", () => {
    const preview = src("p", "Search result corroboration: Nick Hunter - recovr | LinkedIn", "https://www.linkedin.com/in/nicholashunter47", "Nick Hunter Founder and CEO at recovr. Adelaide.");
    const r = resolveIdentity(mp("", [preview]));
    expect(r.confirmed.has("b")).toBe(true);
    expect(r.rejected.has("a")).toBe(true);
  });

  it("drops namesake directory pages at scan time when the employer is known", () => {
    const drop = namesakeWeakPages("Nick Hunter", "Rise Growth Partners", [{ url: "e", text: EQUILAR }, { url: "v", text: VILLAGE }]);
    expect([...drop]).toEqual(["v"]);
    expect(namesakeWeakPages("Nick Hunter", "", [{ url: "e", text: EQUILAR }, { url: "v", text: VILLAGE }]).size).toBe(0);
  });

  it("drops memorial pages and unrelated author pages for a known employer at scan time", () => {
    const anchor = { slug: "dana-fieldstone-1", text: "Office Coordinator. Manage calendars for the Brightline Grid leadership team in Denver, prepare agendas in Outlook and Teams." };
    const pages = [
      { url: "https://www.legacy.com/us/obituaries/x/name/dana-fieldstone", text: "Dana Fieldstone Obituary. Dana Fieldstone passed away peacefully, survived by her family." },
      { url: "https://arxiv.example/authors/Dana%20Fieldstone", text: "Dana Fieldstone | arXiv\n# Dana Fieldstone\nWebs are graphical objects. Recently, Gaetz and Swanson found a basis. In this paper, we find tableaux for Lie algebras." },
      { url: "https://podcast.example/ep/dana", text: "Guest Dana Fieldstone joins us from Denver to talk about how she runs Outlook and Teams for a fast growing grid company." },
      { url: "https://other.example/dana", text: "Dana Fieldstone links https://www.linkedin.com/in/dana-fieldstone-1 from her talk page." },
    ];
    const drop = namesakeWeakPages("Dana Fieldstone", "Brightline Grid", pages, anchor);
    expect([...drop].sort()).toEqual(["https://arxiv.example/authors/Dana%20Fieldstone", "https://www.legacy.com/us/obituaries/x/name/dana-fieldstone"]);
    expect(namesakeWeakPages("Dana Fieldstone", "", pages.slice(0, 1)).size).toBe(1);
  });

  it("rejects a saved memorial page even when it shares the employer name", () => {
    const m = mp("Rise Growth Partners", [src("o", "Name + author page URL match (review attribution): Nick Hunter Obituary", "https://www.legacy.com/us/obituaries/nick-hunter", "Nick Hunter of Rise Growth Partners passed away. He is survived by his wife.")]);
    expect(resolveIdentity(m).rejected.has("o")).toBe(true);
  });

  it("reads regional LinkedIn hosts as the same profile", () => {
    expect(linkedInProfileSlug("https://au.linkedin.com/in/nicholashunter47")).toBe("nicholashunter47");
    expect(linkedInProfileSlug("https://evil.com/in/nicholashunter47")).toBeNull();
    expect(linkedInProfileSlug("https://xx.evil.linkedin.com.attacker.io/in/a1b2c")).toBeNull();
  });
});

describe("identity resolution on saved-profile patterns", () => {
  it("confirms a distinctive-name page that shares two proper nouns and no conflicting employer", () => {
    const anchor = src("x", "Exact-profile-linked page: Garth Moulton - Crunchbase", "https://crunchbase.com/person/garth", "Garth co-founded the company with partners at Jigsaw, later acquired by Salesforce, and lives near Charlotte today.");
    const weak = src("w", "Name + author page URL match (review attribution): Garth Moulton", "https://stjacademy.org/garth-moulton", "This year the speaker co-founded Jigsaw, sold it to Salesforce and serves on the board in Charlotte.");
    const m = { ...mp(), subject: { name: "Garth Moulton", headline: "", role: "", company: "" }, sources: [anchor, weak] } as unknown as Mindprint;
    expect(resolveIdentity(m).confirmed.has("w")).toBe(true);
  });
  it("ignores junk headline matches such as 'at least'", () => {
    expect(headlineCandidates("Matt Zinman", "Matt Zinman is a difference-maker devoted to enriching at least 25 million people")).toEqual([]);
  });
});

describe("source hygiene", () => {
  it("never treats people-search brokers as evidence", async () => {
    const { personDataBrokerUrl } = await import("./identity-resolution");
    expect(personDataBrokerUrl("https://www.whitepages.com/name/Nick-Hunter")).toBe(true);
    expect(personDataBrokerUrl("https://www.signalhire.com/profiles/x")).toBe(true);
    expect(personDataBrokerUrl("https://www.youtube.com/watch?v=1")).toBe(false);
  });
  it("matches citations to saved sources across URL spellings", async () => {
    const { canonicalSourceUrl } = await import("./facts-only");
    expect(canonicalSourceUrl(" linkedin.com/in/peggy-n-6327a992")).toBe(canonicalSourceUrl("https://www.linkedin.com/in/peggy-n-6327a992/"));
    expect(canonicalSourceUrl("https://www.example.com/a/")).toBe(canonicalSourceUrl("example.com/a"));
  });
  it("does not crash on a saved profile with no sources", () => {
    const m = { ...mp(), sources: null, evidence: null } as unknown as Mindprint;
    expect(factsOnlyMindprint(m).sources).toEqual([]);
  });
});
