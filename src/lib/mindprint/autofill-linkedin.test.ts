import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({ validator: () => ({ handler: (fn: unknown) => fn }) }),
}));
vi.mock("./free-first-discovery.server", () => ({
  discoverFreeProfessionalSources: vi.fn(), freeDiscoveryConfigured: vi.fn(), resolveLinkedInPublicIdentity: vi.fn(),
}));
vi.mock("./aetheris-crawl.server", () => ({ aetherisCrawlText: vi.fn() }));
vi.mock("./photo.functions", () => ({ fetchLinkedInPhoto: vi.fn(async () => null) }));
vi.mock("../gate.server", () => ({ getGateUser: vi.fn(async () => "owner") }));
vi.mock("./public-reader.server", async importOriginal => ({
  ...await importOriginal<typeof import("./public-reader.server")>(), readPublicPageFallback: vi.fn(),
}));

import { runPublicSourceEnrichment, fetchPublicCandidateText } from "./autofill.functions";
import { getGateUser } from "../gate.server";
import { discoverFreeProfessionalSources, freeDiscoveryConfigured, resolveLinkedInPublicIdentity } from "./free-first-discovery.server";
import { aetherisCrawlText } from "./aetheris-crawl.server";
import { readPublicPageFallback } from "./public-reader.server";

const url = "https://www.linkedin.com/in/thejaneexample";
const body = "# Jane Example\nJane Example leads operations and mentors new managers.\n" +
  "Professional experience with public service organizations. ".repeat(145) +
  "\nEducation: Example University, MSc Operations, 2015.\n" +
  "Career history: senior operations manager and director. ".repeat(300);
const response = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "Content-Type": "application/json" },
});

beforeEach(() => {
  vi.clearAllMocks();
  for (const key of ["FIRECRAWL_API_KEY", "FIRECRAWL_API_KEY_1", "FIRECRAWL_API_KEY_2", "LOVABLE_API_KEY"]) vi.stubEnv(key, "");
  vi.mocked(freeDiscoveryConfigured).mockReturnValue(false);
  vi.mocked(discoverFreeProfessionalSources).mockResolvedValue({ hits: [], requests: 0, provider: "none" });
  vi.mocked(resolveLinkedInPublicIdentity).mockResolvedValue({ name: "", company: "", profileHit: null });
  vi.mocked(aetherisCrawlText).mockResolvedValue(null);
  vi.mocked(readPublicPageFallback).mockResolvedValue(null);
  vi.mocked(getGateUser).mockResolvedValue("owner");
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("Unexpected network call"); }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("LinkedIn enrichment regression", () => {
  it.each(["402", "403", "refused", "incomplete", "truncated"])("keeps literal profile background when AI synthesis is %s", async failure => {
    vi.stubEnv("LOVABLE_API_KEY", "test-ai-key");
    vi.mocked(readPublicPageFallback).mockResolvedValue(`# Jane Example
## Education
### Example University
MSc Operations
2013 - 2015
## Experience
### Founder & CEO
Example Company
2020 - Present`);
    vi.stubGlobal("fetch", vi.fn(async () => {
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
    vi.mocked(readPublicPageFallback).mockResolvedValue("# Jane Example\n" +
      "Jane Example studied Operations at Example University and worked as Director at Example Company. Jane founded Example Venture. ".repeat(3));
    const extracted = {
      name: "Jane Example", summary: "AI extracted profile facts.",
      education: [{ school: "Example University", detail: "Operations", years: "", source: 0 }],
      career: [{ organization: "Example Company", title: "Director", years: "", source: 0 }],
      businesses: [{ name: "Example Venture", relationship: "Founder", description: "", url: "", source: 0 }],
      psychology: { workingStyle: null, motivators: "invalid optional field" }, mbti: null,
      sources: [{ index: 0, kind: "linkedin", excerpts: null }],
    };
    vi.stubGlobal("fetch", vi.fn(async () => new Response("data: " + JSON.stringify({
      type: "response.completed", response: { status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(extracted) }] }] },
    }), { headers: { "Content-Type": "text/event-stream" } })));
    const result = await runPublicSourceEnrichment(url);
    expect(result.dossier?.summary).toBe("AI extracted profile facts.");
    expect(result.dossier?.education[0]).toMatchObject({ school: "Example University", sourceUrl: url });
    expect(result.dossier?.career[0]).toMatchObject({ organization: "Example Company", title: "Director", sourceUrl: url });
    expect(result.dossier?.businesses[0]).toMatchObject({ name: "Example Venture", relationship: "Founder", sourceUrl: url });
    expect(result.dossier?.psychology.workingStyle).toEqual([]);
    expect(result.dossier?.mbti).toBeNull();
  });

  it("retains24k candidate text through managed fallback while preserving the workspace gate", async () => {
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
    vi.mocked(readPublicPageFallback).mockResolvedValue(plain);
    const result = await runPublicSourceEnrichment(url);
    expect(result.ok).toBe(true);
    expect(result.name).toBe("");
    expect(result.dossier?.education).toEqual([{ school: "Example University", detail: "MSc Operations", years: "2015", sourceUrl: url }]);
    expect(result.sources[0]).toMatchObject({ url, kind: "linkedin", excerpts: [plain.slice(0, 24000).trim()] });
    expect(result.researchStats).toMatchObject({ attempted: 1, retrieved: 1, inaccessible: 0, analyzed: 0 });
    expect(discoverFreeProfessionalSources).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("retrieves a compact handle before the name gate with no search provider", async () => {
    vi.mocked(readPublicPageFallback).mockResolvedValue(body);
    const result = await runPublicSourceEnrichment(url);
    expect(readPublicPageFallback).toHaveBeenCalledWith(url);
    expect(result.ok).toBe(true);
    expect(result.name).toBe("Jane Example");
    expect(result.sources[0].url).toBe(url);
    expect(result.sources[0].excerpts[0]).toContain("Education: Example University");
    expect(result.researchStats).toMatchObject({ attempted: 1, retrieved: 1, inaccessible: 0 });
  });

  it("uses Firecrawl metadata on the submitted profile and survives failed search lanes", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY", "test-key");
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

  it("retains a richer exact-profile search scrape when the public reader returns only a short preview", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY", "test-key");
    vi.mocked(readPublicPageFallback).mockResolvedValue("# Jane Example\n" + "Jane Example leads operations. ".repeat(6));
    vi.stubGlobal("fetch", vi.fn(async () => response({ data: { web: [{
      url, title: "Jane Example - Director | LinkedIn", description: "An older search snippet.", markdown: body,
    }] } })));
    const result = await runPublicSourceEnrichment(url);
    expect(result.ok).toBe(true);
    expect(result.sources).toHaveLength(1);
    expect(result.sources[0].excerpts[0]).toBe(body.slice(0, 24000));
    expect(result.sources[0].excerpts[0]).toContain("Education: Example University");
  });

  it("uses only an exact Firecrawl profile hit when direct retrieval has no identity", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY", "test-key");
    vi.stubGlobal("fetch", vi.fn(async (target: string, init?: RequestInit) => {
      if (target.endsWith("/scrape")) return response({ error: "Enrichment is not enabled for person profiles on this team" }, 403);
      const query = JSON.parse(String(init?.body)).query;
      return response({ data: { web: query.startsWith("site:") ? [
        { url: "https://www.linkedin.com/in/someoneelse", title: "Wrong Person | LinkedIn", markdown: body },
        { url, title: "Jane Example - Director | LinkedIn", description: "An older search snippet.", markdown: body },
      ] : [] } });
    }));
    const result = await runPublicSourceEnrichment(url);
    expect(result.ok).toBe(true);
    expect(result.name).toBe("Jane Example");
    expect(result.sources).toHaveLength(1);
    expect(result.sources[0].url).toBe(url);
    expect(result.sources[0].excerpts[0]).toBe(body.slice(0, 24000));
    expect(result.researchStats).toMatchObject({ attempted: 1, retrieved: 0, inaccessible: 1, queries: 3 });
  });

  it("does not use a different profile's title to resolve an opaque handle", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY", "test-key");
    vi.stubGlobal("fetch", vi.fn(async (target: string) => target.endsWith("/scrape") ? response({ error: "Enrichment is not enabled for person profiles on this team" }, 403) :
      response({ data: { web: [{ url: "https://www.linkedin.com/in/someoneelse", title: "Wrong Person | LinkedIn", markdown: body }] } })));
    const result = await runPublicSourceEnrichment(url);
    expect(result.ok).toBe(false);
    expect(result.sources).toEqual([]);
    expect(discoverFreeProfessionalSources).not.toHaveBeenCalled();
  });

  it.each(["LinkedIn Login, Sign in | LinkedIn", "Access Denied", "Just a moment", "Too Many Requests", "Service Unavailable"])("rejects extractor error title %s and continues to the public reader", async title => {
    vi.mocked(aetherisCrawlText).mockResolvedValue("Title: " + title + "\n" + "Enter your password and sign in or try again later. ".repeat(20));
    vi.mocked(readPublicPageFallback).mockResolvedValue(body);
    const result = await runPublicSourceEnrichment(url);
    expect(result.ok).toBe(true);
    expect(readPublicPageFallback).toHaveBeenCalledOnce();
    expect(result.sources[0].excerpts[0]).not.toContain("Enter your password");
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
    vi.mocked(readPublicPageFallback).mockResolvedValue(body);
    const quote = "Jane Example leads operations and mentors new managers.";
    vi.stubGlobal("fetch", vi.fn(async (target: string, init?: RequestInit) => {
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
