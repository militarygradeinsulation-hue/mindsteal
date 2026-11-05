import { describe, expect, it } from "vitest";
import { cachedPublicText, rememberPublicText, freeFirstPublicText } from "./free-first-research.server";

describe("free-first research", () => {
  it("starts with no cached page", () => {
    expect(cachedPublicText("https://example.com/never-cached")).toBeNull();
  });
  it("does not cache empty or invalid content", () => {
    rememberPublicText("https://example.com/empty", "");
    expect(cachedPublicText("https://example.com/empty")).toBeNull();
  });
  it("rejects local and non-HTTPS destinations before fetching", async () => {
    expect(await freeFirstPublicText("http://localhost:3000/private")).toBeNull();
    expect(await freeFirstPublicText("http://example.com")).toBeNull();
  });
});
