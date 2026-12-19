import { describe, expect, it } from "vitest";
import { parseSiteEvent, referrerHost, safePath } from "./site-events";

describe("site interest events", () => {
  it("keeps paths only and hides share tokens", () => {
    expect(safePath("/examples/alex?utm=x#top")).toBe("/examples/alex");
    expect(safePath("/shared-intel/b3duZXI.secret")).toBe("/shared-intel/:token");
    expect(safePath("/reports/abc/print")).toBe("/reports/:token/print");
  });
  it("accepts only the fixed shape", () => {
    expect(parseSiteEvent({ visitor: "abcdefghijkl", session: "abcdefgh", event: "view", path: "/" })?.event).toBe("view");
    expect(parseSiteEvent({ visitor: "short", session: "abcdefgh", event: "view" })).toBeNull();
    expect(parseSiteEvent({ visitor: "abcdefghijkl", session: "abcdefgh", event: "delete" })).toBeNull();
    expect(parseSiteEvent({ visitor: "ABCDEFGHIJKL", session: "abcdefgh", event: "view" })).toBeNull();
    expect(parseSiteEvent({ visitor: "abcdefghijkl", session: "abcdefgh", event: "click", label: "x".repeat(400) })?.label).toHaveLength(160);
  });
  it("records the referring host, not the full URL, and drops own-site referrers", () => {
    expect(referrerHost("https://www.linkedin.com/feed/?q=secret")).toBe("www.linkedin.com");
    expect(referrerHost("https://mindsteal.lovable.app/x", "mindsteal.lovable.app")).toBe("");
    expect(referrerHost("not a url")).toBe("");
  });
});
