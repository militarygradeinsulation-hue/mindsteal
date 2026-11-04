import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ aetheris: vi.fn(), reader: vi.fn(), discovery: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    inputValidator: (validate: (input: unknown) => unknown) => ({
      handler: (fn: (args: { data: unknown }) => unknown) =>
        async (args: { data: unknown }) => fn({ data: validate(args.data) }),
    }),
  }),
}));
vi.mock("./autofill.functions", () => ({ runPublicSourceEnrichment: mocks.discovery }));
vi.mock("./aetheris-crawl.server", () => ({ aetherisCrawlText: mocks.aetheris }));
vi.mock("./public-reader.server", async importOriginal => ({
  ...await importOriginal<typeof import("./public-reader.server")>(), readPublicPageFallback: mocks.reader,
}));

const approvedUrls = [
  "https://www.acquisition.com/about-alex-hormozi-acquisition",
  "https://www.acquisition.com/bio-alex",
  "https://www.acquisition.com/books",
];
const laterSection = "Later career section: published books, professional education, and documented milestones.";
const fullText = "# Official public biography\n" +
  "Public biography describes verified professional history. ".repeat(300) +
  "\n\n" + laterSection + "\n\n" + "Published works and public statements. ".repeat(300);
const jsonResponse = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "Content-Type": "application/json" },
});

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  for (const key of ["FIRECRAWL_API_KEY", "FIRECRAWL_API_KEY_1", "FIRECRAWL_API_KEY_2", "LOVABLE_API_KEY"]) vi.stubEnv(key, "");
  mocks.aetheris.mockResolvedValue(null);
  mocks.reader.mockResolvedValue(null);
  mocks.discovery.mockResolvedValue({ sources: [], dossier: null, searched: 0 });
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("Unexpected network call"); }));
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("public example provider fallback", () => {
  it("retrieves approved pages using only the managed key and retains text beyond the old 14k cap", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY_1", "managed-test-key");
    const fetchedUrls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (endpoint: string, init?: RequestInit) => {
      expect(endpoint).toBe("https://api.firecrawl.dev/v2/scrape");
      expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer managed-test-key");
      expect(init?.signal).toBeDefined();
      fetchedUrls.push(JSON.parse(String(init?.body)).url);
      return jsonResponse({ data: { markdown: fullText } });
    }));
    const providers = await import("./public-research-provider.server");
    const retrieve = vi.spyOn(providers, "retrievePublicResearchText");
    const createState = vi.spyOn(providers, "createPublicResearchProviderState");
    const { readPublicExampleMindprint } = await import("./public-example-report.functions");
    const result = await readPublicExampleMindprint({ data: { slug: "alex-hormozi" } });

    expect(result?.retrieved).toBe(3);
    expect(fetchedUrls.sort()).toEqual([...approvedUrls].sort());
    expect(result?.mp.sources.every(source => source.text.length > 14000 && source.text.length <= 24000 && source.text.includes(laterSection))).toBe(true);
    expect(createState).toHaveBeenCalledOnce();
    expect(retrieve).toHaveBeenCalledTimes(3);
    expect(new Set(retrieve.mock.calls.map(call => call[1])).size).toBe(1);
    expect(mocks.discovery.mock.calls[0][2]).toBe(retrieve.mock.calls[0][1]);
  });

  it("keeps the example's 250-character threshold when a provider returns a short preview", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY_1", "managed-test-key");
    const preview = "# Public biography\n" + "Short public career summary. ".repeat(7);
    expect(preview.length).toBeLessThan(250);
    expect(preview.length).toBeGreaterThan(170);
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ data: { markdown: preview } })));
    const { readPublicExampleMindprint } = await import("./public-example-report.functions");
    const result = await readPublicExampleMindprint({ data: { slug: "alex-hormozi" } });
    expect(result?.retrieved).toBe(0);
    expect(result?.mp.sources).toEqual([]);
  });

  it("rejects an unapproved target before any provider request", async () => {
    const { readPublicExampleMindprint } = await import("./public-example-report.functions");
    await expect(readPublicExampleMindprint({ data: { slug: "https://unapproved.example/profile" } })).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
    expect(mocks.aetheris).not.toHaveBeenCalled();
    expect(mocks.discovery).not.toHaveBeenCalled();
  });
});
