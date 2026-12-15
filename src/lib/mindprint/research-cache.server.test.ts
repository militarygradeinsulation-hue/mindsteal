import { describe, expect, it } from "vitest";
import { researchPageCacheKey } from "./research-cache.server";

describe("research cache keys and URL eligibility", () => {
  it("shares keys for identical public pages regardless of tracking parameters", () => {
    expect(researchPageCacheKey("https://example.org/team/jane?utm_source=email"))
      .toBe(researchPageCacheKey("https://example.org/team/jane"));
  });
  it("rejects malformed, internal and non-HTTPS URLs", () => {
    expect(researchPageCacheKey("http://example.org/team/jane")).toBeNull();
    expect(researchPageCacheKey("https://localhost/internal")).toBeNull();
    expect(researchPageCacheKey("https://192.168.1.1/private")).toBeNull();
  });
  it("produces a stable 64-character hash, not raw URL or account content", () => {
    const key = researchPageCacheKey("https://example.org/team/jane");
    expect(key).toMatch(/^[a-f0-9]{64}$/);
    expect(key).not.toContain("jane");
  });
});
