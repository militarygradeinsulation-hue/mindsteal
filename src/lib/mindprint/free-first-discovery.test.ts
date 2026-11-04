import { afterEach, describe, expect, it, vi } from "vitest";
import { discoveryQueries, discoverFreeProfessionalSources, resolveLinkedInPublicIdentity } from "./free-first-discovery.server";
import { aetherisCrawlText, aetherisCrawlConfigured } from "./aetheris-crawl.server";
import { readFileSync } from "node:fs";

const oldBrave = process.env["BRAVE_SEARCH_API_KEY"];
const oldGoogle = process.env["GOOGLE_SEARCH_API_KEY"];
const oldCx = process.env["GOOGLE_SEARCH_ENGINE_ID"];
const oldCrawl = process.env["AETHERIS_CRAWL_URL"];
const oldKey = process.env["AETHERIS_CRAWL_API_KEY"];
const oldFetch = globalThis.fetch;
afterEach(() => {
  if (oldBrave === undefined) delete process.env["BRAVE_SEARCH_API_KEY"]; else process.env["BRAVE_SEARCH_API_KEY"] = oldBrave;
  if (oldGoogle === undefined) delete process.env["GOOGLE_SEARCH_API_KEY"]; else process.env["GOOGLE_SEARCH_API_KEY"] = oldGoogle;
  if (oldCx === undefined) delete process.env["GOOGLE_SEARCH_ENGINE_ID"]; else process.env["GOOGLE_SEARCH_ENGINE_ID"] = oldCx;
  if (oldCrawl === undefined) delete process.env["AETHERIS_CRAWL_URL"]; else process.env["AETHERIS_CRAWL_URL"] = oldCrawl;
  if (oldKey === undefined) delete process.env["AETHERIS_CRAWL_API_KEY"]; else process.env["AETHERIS_CRAWL_API_KEY"] = oldKey;
  globalThis.fetch = oldFetch;
});
describe("free first professional source discovery", () => {
  it("identifies an exact LinkedIn public profile and uses it to start wider research", async () => {
    process.env["BRAVE_SEARCH_API_KEY"] = "test-key";
    globalThis.fetch = vi.fn(async () => ({
      ok: true, json: async () => ({ web: { results: [
        { url: "https://www.linkedin.com/in/adam-pintar/", title: "Adam Pintar - Creative Director | LinkedIn",
          description: "Professional listing" },
        { url: "https://www.linkedin.com/in/another-adam-pintar/", title: "Another Adam Pintar | LinkedIn" },
      ] } }),
    })) as unknown as typeof fetch;
    const match = await resolveLinkedInPublicIdentity("https://www.linkedin.com/in/adam-pintar/");
    expect(match.name).toBe("Adam Pintar");
    expect(match.profileHit?.url).toContain("/in/adam-pintar/");
    const invalid = await resolveLinkedInPublicIdentity("https://example.com/in/adam-pintar");
    expect(invalid.profileHit).toBeNull();
  });
  it("extracts a company from the same trusted confirmed-profile title used for the name, 'at Company' format", async () => {
    process.env["BRAVE_SEARCH_API_KEY"] = "test-key";
    globalThis.fetch = vi.fn(async () => ({
      ok: true, json: async () => ({ web: { results: [
        { url: "https://www.linkedin.com/in/lisa-broderick/", title: "Lisa Broderick - Marketing Director at XYZ Inc. | LinkedIn" },
      ] } }),
    })) as unknown as typeof fetch;
    const match = await resolveLinkedInPublicIdentity("https://www.linkedin.com/in/lisa-broderick/");
    expect(match.name).toBe("Lisa Broderick");
    expect(match.company).toBe("XYZ Inc");
  });
  it("extracts a company from the same trusted confirmed-profile title used for the name, dash-separated format", async () => {
    process.env["BRAVE_SEARCH_API_KEY"] = "test-key";
    globalThis.fetch = vi.fn(async () => ({
      ok: true, json: async () => ({ web: { results: [
        { url: "https://www.linkedin.com/in/lisa-broderick/", title: "Lisa Broderick - CEO - Acme Corp | LinkedIn" },
      ] } }),
    })) as unknown as typeof fetch;
    const match = await resolveLinkedInPublicIdentity("https://www.linkedin.com/in/lisa-broderick/");
    expect(match.company).toBe("Acme Corp");
  });
  it("leaves company blank rather than mistaking a bare role title for one", async () => {
    process.env["BRAVE_SEARCH_API_KEY"] = "test-key";
    globalThis.fetch = vi.fn(async () => ({
      ok: true, json: async () => ({ web: { results: [
        { url: "https://www.linkedin.com/in/lisa-broderick/", title: "Lisa Broderick - Freelance Writer | LinkedIn" },
      ] } }),
    })) as unknown as typeof fetch;
    const match = await resolveLinkedInPublicIdentity("https://www.linkedin.com/in/lisa-broderick/");
    expect(match.company).toBe("");
  });
  it("pasting LinkedIn automatically invokes the same public web research", () => {
    const scan = readFileSync(new URL("../../routes/_app.scan.tsx", import.meta.url), "utf8");
    const server = readFileSync(new URL("./autofill.functions.ts", import.meta.url), "utf8");
    expect(scan).toContain("onPaste={(e) =>");
    expect(scan).toContain("runAutofill(pasted)");
    expect(server).toContain("resolveLinkedInPublicIdentity(data.url)");
    expect(server).toContain("discoverFreeProfessionalSources(person, company)");
  });

  it("builds six broad non-LinkedIn-gated professional queries", () => {
    const q = discoveryQueries("Adam Pintar", "Indianapolis Indians");
    expect(q).toHaveLength(6);
    expect(q.some(x => x.includes("interview podcast"))).toBe(true);
    expect(q.some(x => x.includes("professional career"))).toBe(true);
    expect(q.some(x => x.includes("education university"))).toBe(true);
    expect(q.some(x => x.includes("professional experience"))).toBe(true);
    expect(q.every(x => x.includes("Adam Pintar"))).toBe(true);
    expect(discoveryQueries("Unknown", "Example")).toEqual([]);
  });
  it("calls free discovery without touching Firecrawl and caches repeat lookups", async () => {
    process.env["BRAVE_SEARCH_API_KEY"] = "test-key";
    delete process.env["GOOGLE_SEARCH_API_KEY"]; delete process.env["GOOGLE_SEARCH_ENGINE_ID"];
    const fetchMock = vi.fn(async (input: string | URL) => {
      expect(String(input)).toContain("api.search.brave.com");
      return { ok: true, json: async () => ({ web: { results: [
        { url: "https://example.org/interview/adam-pintar", title: "Adam Pintar at Indianapolis Indians", description: "A career interview" },
      ] } }) } as Response;
    });
    globalThis.fetch = fetchMock as typeof fetch;
    const first = await discoverFreeProfessionalSources("Adam Pintar", "Indianapolis Indians");
    expect(first.hits).toHaveLength(1);
    expect(first.requests).toBe(6);
    const again = await discoverFreeProfessionalSources("Adam Pintar", "Indianapolis Indians");
    expect(again.requests).toBe(0);
    expect(again.hits[0].url).toBe(first.hits[0].url);
    expect(fetchMock).toHaveBeenCalledTimes(6);
  });
  it("calls the Aetheris service before paid extraction and uses its real markdown", async () => {
    process.env["AETHERIS_CRAWL_URL"] = "https://crawl.example.org";
    process.env["AETHERIS_CRAWL_API_KEY"] = "server-only-key";
    const fetchMock = vi.fn(async (_input: unknown, options: RequestInit) => {
      expect(options.headers).toMatchObject({ Authorization: "Bearer server-only-key" });
      return { ok: true, json: async () => ({ success: true, method: "http", cached: false, cost_units: 1,
        markdown: "A professional interview discussing projects, clients and responsibilities. ".repeat(5) }) } as Response;
    });
    globalThis.fetch = fetchMock as typeof fetch;
    expect(aetherisCrawlConfigured()).toBe(true);
    const text = await aetherisCrawlText("https://example.org/interview");
    expect(text?.length).toBeGreaterThan(120);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await aetherisCrawlText("http://localhost:8000/private")).toBeNull();
  });
  it("rejects unsafe crawl endpoint configuration", () => {
    process.env["AETHERIS_CRAWL_URL"] = "http://127.0.0.1:8000";
    expect(aetherisCrawlConfigured()).toBe(false);
  });
  it("wires web-wide search into existing and new Mindprint screens", () => {
    const root = new URL("../../routes/", import.meta.url);
    const profile = readFileSync(new URL("_app.mindprints.$id.tsx", root), "utf8");
    const scan = readFileSync(new URL("_app.scan.tsx", root), "utf8");
    const server = readFileSync(new URL("./autofill.functions.ts", import.meta.url), "utf8");
    expect(profile).toContain("autoResearchPerson");
    expect(profile).toContain("Auto Research · Web-wide");
    expect(scan).toContain("autoResearchPerson");
    expect(scan).toContain("Paste a LinkedIn profile link to start searching");
    expect(server).toContain("discoverFreeProfessionalSources(person, company)");
    expect(server).toContain("const inexpensive = await aetherisCrawlText(url)");
  });
});
