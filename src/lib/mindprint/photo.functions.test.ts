import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const gateUser = vi.hoisted(() => vi.fn());
vi.mock("@tanstack/react-start", () => ({
  createServerOnlyFn: (fn: unknown) => fn,
  createServerFn: () => ({
    inputValidator: (validate: (input: unknown) => unknown) => ({
      handler: (fn: (args: { data: unknown }) => unknown) =>
        async (args: { data: unknown }) => fn({ data: validate(args.data) }),
    }),
  }),
}));
vi.mock("../gate.server", () => ({ getGateUser: gateUser }));

import { fetchLinkedInPhoto, findLinkedInPhoto } from "./photo.functions";
import { createPublicResearchProviderState } from "./public-research-provider.server";
import { linkedinSlug, photoFromProfileHtml } from "./photo";

const profile = "https://www.linkedin.com/in/jane-example";
const portrait = "https://media.licdn.com/dms/image/v2/abc/profile-displayphoto-shrink_400_400/0/123?v=beta";
const metadata = { title: "Jane Example | LinkedIn", ogUrl: profile, ogImage: portrait, statusCode: 200 };
const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { "Content-Type": "application/json" },
});

beforeEach(() => {
  vi.clearAllMocks();
  for (const key of ["FIRECRAWL_API_KEY", "FIRECRAWL_API_KEY_1", "FIRECRAWL_API_KEY_2", "firecrawl3", "SCRAPEDO_API_KEY"]) vi.stubEnv(key, "");
  gateUser.mockResolvedValue("owner");
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("Unexpected network call"); }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("profile photos through allowed scanning connections", () => {
  it("uses managed Firecrawl metadata without a direct LinkedIn request or page body", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY_1", "managed-photo-key");
    const fetchMock = vi.fn(async (endpoint: string, init?: RequestInit) => {
      expect(endpoint).toBe("https://api.firecrawl.dev/v2/scrape");
      expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer managed-photo-key");
      expect(JSON.parse(String(init?.body)).url).toBe(profile);
      expect(init?.signal).toBeDefined();
      return response({ success: true, data: { metadata } });
    });
    vi.stubGlobal("fetch", fetchMock);
    expect(await fetchLinkedInPhoto("https://linkedin.com/in/JANE-EXAMPLE/?utm_source=share")).toBe(portrait);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("uses the managed connection after personal quota is exhausted and shares that state", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY", "personal-photo-key");
    vi.stubEnv("FIRECRAWL_API_KEY_1", "managed-photo-key");
    const authorization: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (endpoint: string, init?: RequestInit) => {
      expect(endpoint).toBe("https://api.firecrawl.dev/v2/scrape");
      const key = new Headers(init?.headers).get("Authorization")!;
      authorization.push(key);
      return key === "Bearer personal-photo-key" ? response({ error: "Insufficient credits" }, 402)
        : response({ success: true, data: { metadata } });
    }));
    const providers = createPublicResearchProviderState();
    expect(await fetchLinkedInPhoto(profile, providers)).toBe(portrait);
    expect(await fetchLinkedInPhoto(profile, providers)).toBe(portrait);
    expect(authorization).toEqual(["Bearer personal-photo-key", "Bearer managed-photo-key", "Bearer managed-photo-key"]);
  });

  it.each([
    { ...metadata, ogUrl: profile + "-other" },
    { ...metadata, ogImage: "https://media.licdn.com/dms/image/v2/abc/company-logo_400_400/0/123" },
    { ...metadata, title: "LinkedIn Login, Sign in | LinkedIn" },
  ])("does not use another person's photo, a company logo, or authwall metadata", async badMetadata => {
    vi.stubEnv("FIRECRAWL_API_KEY_1", "managed-photo-key");
    vi.stubGlobal("fetch", vi.fn(async () => response({ success: true, data: { metadata: badMetadata } })));
    expect(await fetchLinkedInPhoto(profile)).toBeNull();
  });

  it("rejects profile-looking URLs on other hosts before any metered request", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY_1", "managed-photo-key");
    const invalid = "https://example.com/linkedin.com/in/jane-example";
    expect(linkedinSlug(invalid)).toBeNull();
    expect(await fetchLinkedInPhoto(invalid)).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
    const html = `<meta property="og:url" content="${profile}-other"><meta property="og:image" content="${portrait}">`;
    expect(photoFromProfileHtml(html, profile)).toBeNull();
  });

  it("requires an unlocked workspace before the explicit metered photo lookup", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY_1", "managed-photo-key");
    gateUser.mockResolvedValue(null);
    expect(await findLinkedInPhoto({ data: { url: profile } })).toEqual({ ok: false, error: "Unlock Mindprint before looking up profile photos." });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("makes no direct network fallback when no allowed connection is configured", async () => {
    expect(await fetchLinkedInPhoto(profile)).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
});
