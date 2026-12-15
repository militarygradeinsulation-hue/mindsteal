import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
// Firecrawl-transport cases switch the free reader off (the removed
// PUBLIC_READER_FIRST flag used to do this); reader-first cases switch it on.
const readerMode = vi.hoisted(() => ({ off: true }));
vi.mock("./public-reader.server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./public-reader.server")>();
  return { ...actual, publicReaderEligible: (url: string) => !readerMode.off && actual.publicReaderEligible(url) };
});

vi.mock("@tanstack/react-start", () => ({
  createServerOnlyFn: (fn: unknown) => fn,
  createServerFn: () => ({ inputValidator: () => ({ handler: (fn: unknown) => fn }) }),
}));
vi.mock("./professional-source-search.server", () => ({ discoverProfessionalSources: vi.fn(), discoverLinkedInFootprint: vi.fn() }));
vi.mock("../gate.server", () => ({ getGateUser: vi.fn(async () => "owner") }));
// Identity regression tests must not consume competitor-search requests.
vi.mock("./competitor-research.server", () => ({
  discoverCompetitiveLandscape: vi.fn(async (company: string) => ({
    company, status: "unavailable", researchedAt: "2026-11-08T00:00:00Z",
    competitors: [], sourceCount: 0, note: "Not in scope for identity regression",
  })),
  unavailableCompetitiveLandscape: vi.fn((company: string) => ({
    company, status: "unavailable", researchedAt: "2026-11-08T00:00:00Z",
    competitors: [], sourceCount: 0, note: "Not in scope for identity regression",
  })),
}));

import { runPublicSourceEnrichment, fetchPublicCandidateText } from "./autofill.functions";
import { getGateUser } from "../gate.server";
import { discoverLinkedInFootprint, discoverProfessionalSources } from "./professional-source-search.server";

const url = "https://www.linkedin.com/in/thejaneexample";
const body = "# Jane Example\nJane Example leads operations and mentors new managers.\n" +
  "Professional experience with public service organizations. ".repeat(145) +
  "\nEducation: Example University, MSc Operations, 2015.\n" +
  "Career history: senior operations manager and director. ".repeat(300);
const response = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "Content-Type": "application/json" },
});

beforeEach(() => {
  readerMode.off = true;
  // These cases cover the optional, owner-enabled direct profile read.
  vi.stubEnv("LINKEDIN_PROFILE_ENRICHMENT", "on");
  vi.clearAllMocks();
  for (const key of ["FIRECRAWL_API_KEY", "FIRECRAWL_API_KEY_1", "FIRECRAWL_API_KEY_2", "firecrawl3", "SCRAPEDO_API_KEY", "LOVABLE_API_KEY"]) vi.stubEnv(key, "");
  vi.stubEnv("FIRECRAWL_API_KEY", "personal-test-key");
  vi.mocked(discoverProfessionalSources).mockResolvedValue({ hits: [], requests: 0, provider: "firecrawl" });
  vi.mocked(discoverLinkedInFootprint).mockResolvedValue({ hits: [], requests: 0, provider: "firecrawl" });
  vi.mocked(getGateUser).mockResolvedValue("owner");
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("Unexpected network call"); }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("LinkedIn enrichment regression", () => {
  it("does not count the deliberately skipped LinkedIn URL as an unreadable page when enrichment is off", async () => {
    vi.stubEnv("LINKEDIN_PROFILE_ENRICHMENT", "off");
    vi.stubEnv("LOVABLE_API_KEY", "test-ai-key");
    vi.mocked(discoverLinkedInFootprint).mockResolvedValueOnce({
      hits: [{
        url,
        title: "Jane Example - Operations Director | LinkedIn",
        description: "Jane Example works in operations at Example Company. Professional background and leadership experience.",
      }],
      requests: 1,
      provider: "firecrawl",
    });
    const result = await runPublicSourceEnrichment(url);
    expect(result.ok).toBe(true);
    expect(result.researchStats).toMatchObject({
      attempted: 0, retrieved: 0, inaccessible: 0, searchExcerpts: 1,
    });
    // A search snippet never becomes a behavioral analysis or claims to be an
    // actual page scrape. A real external bio can use the freed retrieval slot.
    expect(result.researchStats?.analysisStatus).toBe("no_full_pages");
    expect(fetch).not.toHaveBeenCalled();
  });


  it("ignores removed provider credentials and makes no request without Firecrawl or Lovable", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY", "");
    vi.stubEnv("BRAVE_SEARCH_API_KEY", "removed-brave-key");
    vi.stubEnv("GOOGLE_SEARCH_API_KEY", "removed-google-key");
    vi.stubEnv("GOOGLE_SEARCH_ENGINE_ID", "removed-google-engine");
    vi.stubEnv("AETHERIS_CRAWL_URL", "https://removed-crawler.example.org");
    vi.stubEnv("AETHERIS_CRAWL_API_KEY", "removed-crawler-key");
    const result = await runPublicSourceEnrichment(url);
    expect(result.ok).toBe(false);
    expect(result.error).toContain("Public discovery is disabled");
    expect(result.researchStats).toMatchObject({ extractorConfigured: false, attempted: 0, queries: 0 });
    expect(discoverProfessionalSources).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("uses keyless discovery when paid credentials are absent", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY", "");
    vi.stubEnv("MINDPRINT_FREE_LANES", "on");
    const sourceUrl = "https://example.org/team/jane-example";
    vi.mocked(discoverProfessionalSources).mockResolvedValueOnce({ hits: [{ url: sourceUrl, title: "Jane Example - Example Company", markdown: "Jane Example works at Example Company. " + "She coordinates operations and maintains project documentation. ".repeat(12) }], requests: 0, provider: "none" });
    const result = await runPublicSourceEnrichment("", { name: "Jane Example", company: "Example Company" });
    expect(result.ok).toBe(true);
    expect(result.sources.some(source => source.url === sourceUrl)).toBe(true);
    expect(discoverProfessionalSources).toHaveBeenCalled();
    expect(result.researchStats?.extractorConfigured).toBe(true);
  });

  it("reuses the allowed provider's exact-profile photo without another scrape", async () => {
    const photoUrl = "https://media.licdn.com/dms/image/v2/D4E03AQExample/profile-displayphoto-shrink_400_400/profile.jpg";
    vi.stubGlobal("fetch", vi.fn(async (target: string) => {
      expect(target).toBe("https://api.firecrawl.dev/v2/scrape");
      return response({ data: { markdown: body, metadata: { ogImage: photoUrl } } });
    }));
    const result = await runPublicSourceEnrichment(url);
    expect(result.photoUrl).toBe(photoUrl);
    expect(result.dossier?.education[0].school).toBe("Example University");
    expect(fetch).toHaveBeenCalledOnce();
  });

  it.each(["402", "403", "refused", "incomplete", "truncated"])("keeps literal profile background when AI synthesis is %s", async failure => {
    vi.stubEnv("LOVABLE_API_KEY", "test-ai-key");
    const profile = `# Jane Example
## Education
### Example University
MSc Operations
2013 - 2015
## Experience
### Founder & CEO
Example Company
2020 - Present`;
    vi.stubGlobal("fetch", vi.fn(async (target: string) => {
      if (target === "https://api.firecrawl.dev/v2/scrape") return response({ data: { markdown: profile } });
      expect(target).toBe("https://ai.gateway.lovable.dev/v1/responses");
      if (failure === "402" || failure === "403") return response({}, Number(failure));
      const event = failure === "refused" ? { type: "response.refusal.delta", delta: "Unable to provide synthesis" }
        : failure === "incomplete" ? { type: "response.incomplete" }
        : { type: "response.output_text.delta", delta: '{"education":[' };
      return new Response("data: " + JSON.stringify(event), { headers: { "Content-Type": "text/event-stream" } });
    }));
    const result = await runPublicSourceEnrichment(url);
    expect(result.ok).toBe(true);
    expect(result.dossier?.education).toEqual([{ school: "Example University", detail: "MSc Operations", years: "2013 - 2015", sourceUrl: url }]);
    expect(result.dossier?.career).toEqual([{ organization: "Example Company", title: "Founder & CEO", years: "2020 - Present", sourceUrl: url }]);
    expect(result.dossier?.businesses).toEqual([{ name: "Example Company", relationship: "Founder & CEO", description: "", url: "", sourceUrl: url }]);
    expect(result.dossier?.mbti).toBeNull();
    expect(result.dossier?.inferences).toEqual([]);
  });

  it("preserves AI biography from a completed-only response despite malformed interpretive fields", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "test-ai-key");
    const profile = "# Jane Example\n" +
      "Jane Example studied Operations at Example University and worked as Director at Example Company. Jane founded Example Venture. ".repeat(3);
    const extracted = {
      name: "Jane Example", summary: "AI extracted profile facts.",
      education: [{ school: "Example University", detail: "Operations", years: "", source: 0 }],
      career: [{ organization: "Example Company", title: "Director", years: "", source: 0 }],
      businesses: [{ name: "Example Venture", relationship: "Founder", description: "", url: "", source: 0 }],
      psychology: { workingStyle: null, motivators: "invalid optional field" }, mbti: null,
      sources: [{ index: 0, kind: "linkedin", excerpts: null }],
    };
    vi.stubGlobal("fetch", vi.fn(async (target: string) => {
      if (target === "https://api.firecrawl.dev/v2/scrape") return response({ data: { markdown: profile } });
      expect(target).toBe("https://ai.gateway.lovable.dev/v1/responses");
      return new Response("data: " + JSON.stringify({
        type: "response.completed", response: { status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(extracted) }] }] },
      }), { headers: { "Content-Type": "text/event-stream" } });
    }));
    const result = await runPublicSourceEnrichment(url);
    expect(result.dossier?.summary).toBe("AI extracted profile facts.");
    expect(result.dossier?.education[0]).toMatchObject({ school: "Example University", sourceUrl: url });
    expect(result.dossier?.career[0]).toMatchObject({ organization: "Example Company", title: "Director", sourceUrl: url });
    expect(result.dossier?.businesses[0]).toMatchObject({ name: "Example Venture", relationship: "Founder", sourceUrl: url });
    expect(result.dossier?.psychology.workingStyle).toEqual([]);
    expect(result.dossier?.mbti).toBeNull();
  });

  it("retains24k candidate text through managed fallback while preserving the workspace gate", async () => {
    // This verifies the managed Firecrawl path specifically; the separate
    // reader-first tests verify the free path and avoid paid requests.
    readerMode.off = true;
    vi.stubEnv("FIRECRAWL_API_KEY", "");
    vi.stubEnv("FIRECRAWL_API_KEY_1", "managed-test-key");
    const fetchMock = vi.fn(async (target: string, init?: RequestInit) => {
      expect(target).toBe("https://api.firecrawl.dev/v2/scrape");
      expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer managed-test-key");
      return response({ data: { markdown: body, metadata: { title: "Jane Example biography" } } });
    });
    vi.stubGlobal("fetch", fetchMock);
    const result = await fetchPublicCandidateText({ data: { url: "https://example.org/jane-example" } });
    expect(result).toEqual({ ok: true, text: body.slice(0, 24000) });
    expect(result.text.length).toBe(24000);
    expect(fetchMock).toHaveBeenCalledOnce();
    vi.mocked(getGateUser).mockResolvedValue(null);
    const denied = await fetchPublicCandidateText({ data: { url: "https://example.org/jane-example" } });
    expect(denied.ok).toBe(false);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("preserves a retrieved exact profile with no title or H1 without guessing an identity", async () => {
    const plain = body.replace("# Jane Example\n", "");
    vi.stubGlobal("fetch", vi.fn(async (target: string) => target.endsWith("/scrape")
      ? response({ data: { markdown: plain } }) : response({ data: { web: [] } })));
    const result = await runPublicSourceEnrichment(url);
    expect(result.ok).toBe(true);
    expect(result.name).toBe("");
    expect(result.dossier?.education).toEqual([{ school: "Example University", detail: "MSc Operations", years: "2015", sourceUrl: url }]);
    expect(result.sources[0]).toMatchObject({ url, kind: "linkedin", excerpts: [plain.slice(0, 24000).trim()] });
    expect(result.researchStats).toMatchObject({ attempted: 1, retrieved: 1, inaccessible: 0, analyzed: 0 });
    expect(discoverProfessionalSources).not.toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("retrieves a compact handle before requiring a name or broad discovery", async () => {
    vi.stubGlobal("fetch", vi.fn(async (target: string, init?: RequestInit) => {
      expect(target).toBe("https://api.firecrawl.dev/v2/scrape");
      expect(JSON.parse(String(init?.body)).url).toBe(url);
      return response({ data: { markdown: body } });
    }));
    const result = await runPublicSourceEnrichment(url);
    expect(fetch).toHaveBeenCalledOnce();
    expect(result.ok).toBe(true);
    expect(result.name).toBe("Jane Example");
    expect(result.sources[0].url).toBe(url);
    expect(result.sources[0].excerpts[0]).toContain("Education: Example University");
    expect(result.researchStats).toMatchObject({ attempted: 1, retrieved: 1, inaccessible: 0 });
  });

  it("uses Firecrawl metadata on the submitted profile and survives failed search lanes", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY", "test-key");
    vi.mocked(discoverProfessionalSources).mockRejectedValueOnce(new Error("Search provider unavailable"));
    const fetchMock = vi.fn(async (target: string, init?: RequestInit) => {
      expect(init?.signal).toBeDefined();
      if (target.endsWith("/scrape")) {
        expect(JSON.parse(String(init?.body)).url).toBe(url);
        return response({ data: { markdown: body.replace("# Jane Example\n", ""), metadata: { title: "Jane Example - Director | LinkedIn" } } });
      }
      throw new Error("Search provider unavailable");
    });
    vi.stubGlobal("fetch", fetchMock);
    const result = await runPublicSourceEnrichment(url);
    expect(result.ok).toBe(true);
    expect(result.name).toBe("Jane Example");
    expect(result.sources[0].excerpts[0]).toContain("Education: Example University");
    expect(fetchMock.mock.calls.filter(([target]) => target.endsWith("/scrape"))).toHaveLength(1);
  });

  it("retains richer exact-profile content when the first Firecrawl response is only a preview", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY", "test-key");
    vi.stubGlobal("fetch", vi.fn(async () => response({ data: { markdown: "# Jane Example\n" + "Jane Example leads operations. ".repeat(6) } })));
    vi.mocked(discoverProfessionalSources).mockResolvedValueOnce({ hits: [{
      url, title: "Jane Example - Director | LinkedIn", description: "An older search snippet.", markdown: body,
    }], requests: 1, provider: "firecrawl" });
    const result = await runPublicSourceEnrichment(url);
    expect(result.ok).toBe(true);
    expect(result.sources).toHaveLength(1);
    expect(result.sources[0].excerpts[0]).toBe(body.slice(0, 24000));
    expect(result.sources[0].excerpts[0]).toContain("Education: Example University");
  });

  it("builds a factual scan from the exact URL search result when LinkedIn itself is blocked", async () => {
    vi.mocked(discoverLinkedInFootprint).mockResolvedValueOnce({
      hits: [{
        url,
        title: "Jane Example - Co-Founder & Head of Partnerships @ Example Manufacturing",
        description: "Jane Example is a co-founder and partnership leader at Example Manufacturing, working with industrial manufacturers and buyers across growth partnerships.",
      }],
      requests: 6, provider: "firecrawl",
    });
    vi.stubGlobal("fetch", vi.fn(async (target: string) =>
      target.endsWith("/scrape")
        ? response({ error: "Enrichment is not enabled for person profiles on this team" }, 403)
        : response({ data: { web: [] } })));
    const result = await runPublicSourceEnrichment(url);
    expect(result.ok).toBe(true);
    expect(result.name).toBe("Jane Example");
    expect(result.role).toBe("Co-Founder & Head of Partnerships");
    expect(result.company).toBe("Example Manufacturing");
    expect(result.sources).toHaveLength(1);
    expect(result.sources[0].title).toContain("Search result corroboration");
    expect(result.sources[0].excerpts[0]).toContain("co-founder and partnership leader");
    expect(result.researchStats).toMatchObject({ autoAdded: 1, searchExcerpts: 1, retrieved: 0, queries: 6 });
    expect(result.dossier).toBeNull();
  });

  it("recovers Nidal Hamida from the exact indexed AIA LinkedIn title without requiring manual name input", async () => {
    vi.stubEnv("LINKEDIN_PROFILE_ENRICHMENT", "off");
    const target = "https://www.linkedin.com/in/nidalhamida";
    vi.mocked(discoverLinkedInFootprint).mockResolvedValueOnce({
      hits: [
        { url: "https://www.linkedin.com/in/someoneelse", title: "Someone Else - Architect" },
        {
          url: target,
          title: "Nidal Hamida, AIA - Founder at Hamida Architects | LinkedIn",
          description: "Nidal Hamida is the principal of Hamida Architects.",
        },
      ],
      requests: 6, provider: "firecrawl",
    });
    const result = await runPublicSourceEnrichment(target);
    expect(result.ok).toBe(true);
    expect(result.name).toBe("Nidal Hamida");
    expect(result.sources.some(source => source.url === target)).toBe(true);
    expect(result.sources.some(source => source.url.endsWith("/someoneelse"))).toBe(false);
    expect(discoverProfessionalSources).toHaveBeenCalledWith("Nidal Hamida", expect.any(String), expect.anything(), expect.any(String), expect.any(Number));
    expect(result.error).toBeUndefined();
  });

  it("recovers Nidal Hamida when primary indexed lookup is empty but Firecrawl finds the exact URL", async () => {
    vi.stubEnv("LINKEDIN_PROFILE_ENRICHMENT", "off");
    const target = "https://www.linkedin.com/in/nidalhamida";
    vi.mocked(discoverLinkedInFootprint).mockResolvedValueOnce({
      hits: [], requests: 6, provider: "firecrawl",
    });
    const calls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (endpoint: string, init?: RequestInit) => {
      calls.push(endpoint);
      expect(endpoint).toBe("https://api.firecrawl.dev/v2/search");
      const payload = JSON.parse(String(init?.body));
      expect(payload.query).toContain("linkedin.com/in/nidalhamida");
      expect(payload.scrapeOptions).toBeUndefined();
      return response({ success: true, data: { web: [
        { url: "https://www.linkedin.com/in/someoneelse", title: "Nidal Hamida, AIA - Another Profile" },
        { url: target, title: "Nidal Hamida, AIA - Founder of Hamida Architects | LinkedIn",
          description: "Nidal Hamida is a registered architect and founder of Hamida Architects." },
      ] } });
    }));
    const result = await runPublicSourceEnrichment(target);
    expect(result.ok).toBe(true);
    expect(result.error).toBeUndefined();
    expect(result.name).toBe("Nidal Hamida");
    expect(result.sources.some(source => source.url === target)).toBe(true);
    expect(result.sources.some(source => source.url.endsWith("/someoneelse"))).toBe(false);
    expect(result.researchStats?.queries).toBe(7);
    expect(discoverProfessionalSources).toHaveBeenCalled();
    expect(calls).toEqual(["https://api.firecrawl.dev/v2/search"]);
  });

  it("resolves Andy Vanderpool's exact URL from the name fallback and uses the supplied role", async () => {
    vi.stubEnv("LINKEDIN_PROFILE_ENRICHMENT", "off");
    const target = "https://www.linkedin.com/in/andy-vanderpool-5641342bb";
    const queries: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (endpoint: string, init?: RequestInit) => {
      expect(endpoint).toBe("https://api.firecrawl.dev/v2/search");
      const query = JSON.parse(String(init?.body)).query;
      queries.push(query);
      return response({ success: true, data: { web: queries.length === 1 ? [] : [
        { url: "https://www.linkedin.com/in/andy-vanderpool-other",
          title: "Andy Vanderpool - Unrelated employer | LinkedIn" },
        { url: target, title: "Andy Vanderpool | LinkedIn",
          description: "Andy Vanderpool is an experienced senior mortgage underwriter associated with Wells Fargo. Public career and underwriting background." },
      ] } });
    }));
    const result = await runPublicSourceEnrichment(target, { role: "Senior Mortgage Underwriter" });
    expect(result.ok).toBe(true);
    expect(result.name).toBe("Andy Vanderpool");
    expect(result.sources.some(source => source.url === target)).toBe(true);
    expect(result.sources.some(source => source.url.endsWith("andy-vanderpool-other"))).toBe(false);
    expect(discoverProfessionalSources).toHaveBeenCalledWith(
      "Andy Vanderpool", "", expect.anything(), "Senior Mortgage Underwriter", expect.any(Number),
    );
    expect(queries).toHaveLength(2);
  });

  it("uses only an exact Firecrawl profile hit when direct retrieval has no identity", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY", "test-key");
    vi.mocked(discoverLinkedInFootprint).mockResolvedValueOnce({
      hits: [
        { url: "https://www.linkedin.com/in/someoneelse", title: "Wrong Person | LinkedIn", markdown: body },
        { url, title: "Jane Example - Director | LinkedIn", description: "An older search snippet.", markdown: body },
      ],
      requests: 6, provider: "firecrawl",
    });
    vi.stubGlobal("fetch", vi.fn(async (target: string) =>
      target.endsWith("/scrape")
        ? response({ error: "Enrichment is not enabled for person profiles on this team" }, 403)
        : response({ data: { web: [] } })));
    const result = await runPublicSourceEnrichment(url);
    expect(result.ok).toBe(true);
    expect(result.name).toBe("Jane Example");
    expect(result.sources).toHaveLength(1);
    expect(result.sources[0].url).toBe(url);
    expect(result.sources[0].excerpts[0]).toBe(body.slice(0, 24000));
    expect(result.researchStats).toMatchObject({ attempted: 1, retrieved: 0, inaccessible: 1, queries: 6 });
  });

  it.each([true, false])("keeps the full exact-identity search body after a headerless preview (resolved name: %s)", async resolvedName => {
    const full = resolvedName ? body : body.replace("# Jane Example\n", "");
    vi.mocked(discoverLinkedInFootprint).mockResolvedValueOnce({
      hits: [{ url, title: resolvedName ? "Jane Example | LinkedIn" : "", markdown: full }],
      requests: 6, provider: "firecrawl",
    });
    vi.stubGlobal("fetch", vi.fn(async (target: string) => target.endsWith("/scrape")
      ? response({ data: { markdown: "Professional operations and service experience. ".repeat(6) } })
      : response({ data: { web: [] } })));
    const result = await runPublicSourceEnrichment(url);
    expect(result.ok).toBe(true);
    expect(result.name).toBe(resolvedName ? "Jane Example" : "");
    expect(result.sources[0].excerpts[0]).toBe(full.slice(0, 24000).trim());
    expect(result.dossier?.education).toEqual([{ school: "Example University", detail: "MSc Operations", years: "2015", sourceUrl: url }]);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("requests an exact-profile search body after direct retrieval fails on a known-name rescan", async () => {
    vi.mocked(discoverLinkedInFootprint).mockResolvedValueOnce({
      hits: [{ url, title: "Jane A Example | LinkedIn", markdown: body }],
      requests: 6, provider: "firecrawl",
    });
    vi.stubGlobal("fetch", vi.fn(async (target: string) =>
      target.endsWith("/scrape")
        ? response({ error: "Enrichment is not enabled for person profiles on this team" }, 403)
        : response({ data: { web: [] } })));
    const result = await runPublicSourceEnrichment(url, { name: "Jane Example", company: "Example Company" });
    expect(result.ok).toBe(true);
    expect(result.name).toBe("Jane Example");
    expect(result.dossier?.education[0]).toMatchObject({ school: "Example University", sourceUrl: url });
    expect(result.sources[0].excerpts[0]).toBe(body.slice(0, 24000).trim());
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("resolves an opaque handle from a public page that links the exact LinkedIn URL", async () => {
    const bio = "# Jane Example\nJane Example is an operations leader at Example Company.\n[LinkedIn](https://www.linkedin.com/in/thejaneexample)\n" +
      "Jane Example works across operations and service delivery. ".repeat(8);
    vi.mocked(discoverLinkedInFootprint).mockResolvedValueOnce({
      hits: [{ url: "https://example.org/team/jane-example", title: "Jane Example | Example Company", description: "", markdown: bio }],
      requests: 6, provider: "firecrawl",
    });
    vi.mocked(discoverProfessionalSources).mockResolvedValueOnce({
      hits: [{ url: "https://example.org/team/jane-example", title: "Jane Example | Example Company", description: "", markdown: bio }],
      requests: 1, provider: "firecrawl",
    });
    vi.stubGlobal("fetch", vi.fn(async (target: string) =>
      target.endsWith("/scrape")
        ? response({ error: "Enrichment is not enabled for person profiles on this team" }, 403)
        : response({ data: { web: [] } })));
    const result = await runPublicSourceEnrichment(url);
    expect(discoverProfessionalSources).toHaveBeenCalledWith("Jane Example", "", expect.anything(), expect.any(String), expect.any(Number));
    expect(result.ok).toBe(true);
    expect(result.name).toBe("Jane Example");
    expect(result.sources.some(source => source.url === "https://example.org/team/jane-example")).toBe(true);
    expect(result.researchStats?.queries).toBeGreaterThanOrEqual(7);
  });

  it("keeps the guardrail when exact-link pages disagree on the person's name", async () => {
    const jane = "# Jane Example\n[LinkedIn](https://www.linkedin.com/in/thejaneexample)\nJane Example profile.";
    const janet = "# Janet Example\n[LinkedIn](https://www.linkedin.com/in/thejaneexample)\nJanet Example profile.";
    vi.mocked(discoverLinkedInFootprint).mockResolvedValueOnce({
      hits: [
        { url: "https://example.org/jane", title: "Jane Example | Biography", markdown: jane },
        { url: "https://example.net/janet", title: "Janet Example | Biography", markdown: janet },
      ],
      requests: 6, provider: "firecrawl",
    });
    vi.stubGlobal("fetch", vi.fn(async (target: string) =>
      target.endsWith("/scrape")
        ? response({ error: "Enrichment is not enabled for person profiles on this team" }, 403)
        : response({ data: { web: [] } })));
    const result = await runPublicSourceEnrichment(url);
    expect(result.ok).toBe(false);
    expect(result.error).toContain("full name");
    expect(discoverProfessionalSources).not.toHaveBeenCalled();
  });

  it("does not use a different profile's title to resolve an opaque handle", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY", "test-key");
    vi.mocked(discoverLinkedInFootprint).mockResolvedValueOnce({
      hits: [{ url: "https://www.linkedin.com/in/someoneelse", title: "Wrong Person | LinkedIn", markdown: body }],
      requests: 6, provider: "firecrawl",
    });
    vi.stubGlobal("fetch", vi.fn(async (target: string) => target.endsWith("/scrape")
      ? response({ error: "Enrichment is not enabled for person profiles on this team" }, 403)
      : response({ data: { web: [] } })));
    const result = await runPublicSourceEnrichment(url);
    expect(result.ok).toBe(false);
    expect(result.sources).toEqual([]);
    expect(discoverProfessionalSources).not.toHaveBeenCalled();
  });

  // Page-level blocks are not retried on other keys (AGENTS.md): an error page must never become a source.
  it.each(["LinkedIn Login, Sign in | LinkedIn", "Access Denied", "Just a moment", "Too Many Requests", "Service Unavailable"])("rejects error title %s and never saves the error page", async title => {
    vi.stubEnv("FIRECRAWL_API_KEY_1", "managed-test-key");
    vi.stubGlobal("fetch", vi.fn(async (target: string, init?: RequestInit) => {
      expect(target).toBe("https://api.firecrawl.dev/v2/scrape");
      const managed = new Headers(init?.headers).get("Authorization") === "Bearer managed-test-key";
      return response({ data: { markdown: managed ? body : "Enter your password and sign in or try again later. ".repeat(20),
        metadata: { title: managed ? "Jane Example | LinkedIn" : title } } });
    }));
    const result = await runPublicSourceEnrichment(url);
    expect(JSON.stringify(result.sources ?? [])).not.toContain("Enter your password");
    expect(JSON.stringify(result.sources ?? [])).not.toContain(title);
  });

  it("does not preserve a search result's error page when the failure is only in its title", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY", "test-key");
    vi.stubGlobal("fetch", vi.fn(async (target: string) => target.endsWith("/scrape") ? response({ error: "Enrichment is not enabled for person profiles on this team" }, 403) :
      response({ data: { web: [{ url, title: "Access Denied", markdown: "Please try again later. ".repeat(20) }] } })));
    const result = await runPublicSourceEnrichment(url);
    expect(result.ok).toBe(false);
    expect(result.name).toBe("");
    expect(result.sources).toEqual([]);
  });

  it("preserves the full profile before selected AI quotes and includes its middle in the AI request", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "test-ai-key");
    const quote = "Jane Example leads operations and mentors new managers.";
    vi.stubGlobal("fetch", vi.fn(async (target: string, init?: RequestInit) => {
      if (target === "https://api.firecrawl.dev/v2/scrape") return response({ data: { markdown: body } });
      expect(target).toBe("https://ai.gateway.lovable.dev/v1/responses");
      const request = JSON.parse(String(init?.body));
      expect(request.input).toContain("Education: Example University");
      expect(request.input).toContain(body.slice(0, 24000).trim());
      const output = {
        name: "Jane Example", role: "Director", company: "", headline: "", about: "", location: "", summary: "", posts: [],
        education: [], career: [], businesses: [], links: [], topics: [], inferences: [], mindset: {},
        psychology: { overview: "", howToEngage: [], motivators: [], workingStyle: [], decisionStyle: [], pressurePoints: [] },
        mbti: { type: "", confidence: 0, letters: [] }, sources: [{ index: 0, kind: "linkedin", excerpts: [quote] }],
      };
      return new Response("data: " + JSON.stringify({ type: "response.output_text.delta", delta: JSON.stringify(output) }) + "\n\ndata: [DONE]\n\n", {
        headers: { "Content-Type": "text/event-stream" },
      });
    }));
    const result = await runPublicSourceEnrichment(url);
    expect(result.dossier).not.toBeNull();
    expect(result.sources[0].excerpts[0]).toBe(body.slice(0, 24000).trim());
    expect(result.sources[0].excerpts[1]).toBe(quote);
    expect(result.sources[0].excerpts[0]).toContain("Education: Example University");
  });
});

describe("namesake guard", () => {
  it("stops before broad research when only a common slug name and no employer exist", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY", "test-key");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ success: false, error: "blocked" }), { status: 403 })));
    vi.mocked(discoverLinkedInFootprint).mockResolvedValue({ hits: [
      { url: "https://www.linkedin.com/in/emily-jamison", title: "Emily Jamison | LinkedIn", description: "Business Development Associate" },
    ], requests: 1, provider: "firecrawl" });
    const result = await runPublicSourceEnrichment("https://www.linkedin.com/in/emily-jamison-908b5a4/", {});
    expect(result.ok).toBe(false);
    expect(result.error).toContain("Add the company or role");
    expect(discoverProfessionalSources).not.toHaveBeenCalled();
  });
});
