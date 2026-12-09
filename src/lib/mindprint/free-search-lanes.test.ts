import { describe, expect, it } from "vitest";
import { freeDiscovery, mentionsPerson, parseDuckDuckGoHtml } from "./free-search-lanes.server";

const DDG = `<div class="result results_links"><a rel="nofollow" class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3Dabc&rut=x">Nick Hunter on AI platforms</a><a class="result__snippet" href="#">Nick Hunter of Rise Growth Partners explains</a></div>`;

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
const fake = (async (input: RequestInfo | URL) => {
  const url = String(input);
  if (url.includes("duckduckgo")) return new Response(DDG, { status: 200 });
  if (url.includes("itunes.apple.com")) return json({ results: [
    { trackName: "Scaling wealth platforms with Nick Hunter", trackViewUrl: "https://podcasts.apple.com/ep/1", description: "Nick Hunter, VP at Rise Growth Partners", collectionName: "Wealth Tech" },
    { trackName: "Physio startups", trackViewUrl: "https://podcasts.apple.com/ep/2", description: "Nick Hunter from recovr", collectionName: "Health" },
  ] });
  if (url.includes("bsky.app")) return json({ actors: [{ handle: "nick.bsky.social", displayName: "Nick Hunter", description: "AI at Rise Growth Partners" }, { handle: "x", displayName: "Someone Else" }] });
  return new Response("", { status: 404 });
}) as typeof fetch;

describe("free search lanes", () => {
  it("parses DuckDuckGo redirect links", () => {
    expect(parseDuckDuckGoHtml(DDG)[0]).toMatchObject({ url: "https://www.youtube.com/watch?v=abc", title: "Nick Hunter on AI platforms" });
  });
  it("matches nickname variants", () => {
    expect(mentionsPerson("Nicholas Hunter spoke", "Nick Hunter")).toBe(true);
    expect(mentionsPerson("Nick Hunt spoke", "Nick Hunter")).toBe(false);
  });
  it("keeps only hits about the named person and employer", async () => {
    const hits = await freeDiscovery("Nick Hunter", "Rise Growth Partners", fake);
    const urls = hits.map(h => h.url);
    expect(urls).toContain("https://www.youtube.com/watch?v=abc");
    expect(urls).toContain("https://podcasts.apple.com/ep/1");
    expect(urls).not.toContain("https://podcasts.apple.com/ep/2");
    expect(urls).toContain("https://bsky.app/profile/nick.bsky.social");
    expect(urls).not.toContain("https://bsky.app/profile/x");
  });
  it("never throws when every lane fails", async () => {
    expect(await freeDiscovery("Nick Hunter", "", (async () => { throw new Error("down"); }) as typeof fetch)).toEqual([]);
  });
});
