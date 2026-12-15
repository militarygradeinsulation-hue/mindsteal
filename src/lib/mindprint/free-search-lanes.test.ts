import { describe, expect, it } from "vitest";
import { FREE_LANES_DEADLINE_MS, FREE_EXACT_DEADLINE_MS, freeDiscovery, freeExactLinkedInListing, mentionsPerson, parseBingHtml, parseDuckDuckGoHtml } from "./free-search-lanes.server";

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

  it("parses Bing results", () => {
    const html = `<li class="b_algo"><h2><a href="https://au.linkedin.com/in/nicholashunter47">Nick Hunter - Rise Growth Partners | LinkedIn</a></h2><div><p>VP Platform Solutions &amp; AI</p></div></li>`;
    expect(parseBingHtml(html)[0]).toMatchObject({ url: "https://au.linkedin.com/in/nicholashunter47", description: "VP Platform Solutions & AI" });
  });
  it("finds the exact LinkedIn listing for free and normalizes the host", async () => {
    const f = (async (input: RequestInfo | URL) => String(input).includes("duckduckgo")
      ? new Response(`<div class="result"><a class="result__a" href="https://au.linkedin.com/in/nicholashunter47">Nick Hunter - VP Platform Solutions &amp; AI - Rise Growth Partners | LinkedIn</a></div>`, { status: 200 })
      : new Response("", { status: 404 })) as typeof fetch;
    const hit = await freeExactLinkedInListing("nicholashunter47", f);
    expect(hit?.url).toBe("https://www.linkedin.com/in/nicholashunter47");
    expect(hit?.title).toMatch(/Rise Growth Partners/);
  });

  it("never holds a scan longer than the deadline when every engine hangs", async () => {
    const hang = ((_: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_, reject) => init?.signal?.addEventListener("abort", () => reject(new Error("aborted"))))) as typeof fetch;
    const t0 = Date.now();
    expect(await freeDiscovery("Nick Hunter", "Rise Growth Partners", hang)).toEqual([]);
    expect(Date.now() - t0).toBeLessThan(FREE_LANES_DEADLINE_MS + 1500);
    const t1 = Date.now();
    expect(await freeExactLinkedInListing("nicholashunter47", hang)).toBeNull();
    expect(Date.now() - t1).toBeLessThan(FREE_EXACT_DEADLINE_MS + 1500);
  }, 20000);
});

import { roleCompanyFromProfileText } from "./linkedin-headline";
describe("profile anchor", () => {
  it("reads employer and title from a provider record", () => {
    const t = "# Emma Adkisson\n\n**Owner, CEO, Architect @ Emboss Design | Architecture and Interior Design**\n\n- **Title**: Owner/Chief Executive Officer/Director of Design\n- **Company**: [Emboss Design](https://embossdesign.com)\n";
    expect(roleCompanyFromProfileText(t)).toEqual({ role: "Owner/Chief Executive Officer/Director of Design", company: "Emboss Design" });
    expect(roleCompanyFromProfileText("Founder at Aetheris Technology\nMore")).toEqual({ role: "Founder", company: "Aetheris Technology" });
  });
});
