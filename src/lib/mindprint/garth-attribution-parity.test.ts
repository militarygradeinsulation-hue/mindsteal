import { describe, expect, it } from "vitest";
import { classifyResearchHit } from "./research-attribution";
import { selectDiverseResearchDocuments } from "./auto-source-triage";

const profile = "https://www.linkedin.com/in/garthmoulton";
const name = "Garth Moulton";
const company = "Jigsaw";
const body = "Garth Moulton worked with the Jigsaw company and helped customers use data to improve business decisions. ".repeat(3);
const make = (url: string, title: string, markdown = body) => ({ url, title, markdown });

describe("Garth-style identity-first research attribution", () => {
  it("separates exact profile, exact post, backlinks, company support, and editorial path", () => {
    const cases = [
      [make(profile, "Garth Moulton | LinkedIn"), "exact_linkedin", 100],
      [make("https://www.linkedin.com/posts/garthmoulton_post-abc", "Garth Moulton post"), "linkedin_post", 95],
      [make("https://conference.example/speakers/garth", "Speaker biography",
        "Find Garth Moulton at https://www.linkedin.com/in/garthmoulton. " + body), "links_exact_linkedin", 90],
      [make("https://news.example/ceos/speaker", "Jigsaw leadership", body), "name_and_company", 70],
      [make("https://podcasts.example/guest/garth-moulton", "Garth Moulton podcast interview",
        "In the podcast interview, Garth Moulton described entrepreneurship and business decisions. ".repeat(3)), "name_and_url", 60],
    ] as const;
    for (const [hit, expected, score] of cases) {
      const result = classifyResearchHit(hit, profile, name, expected === "name_and_url" ? "" : company);
      expect(result?.attribution).toBe(expected);
      expect(result?.score).toBe(score);
    }
  });
  it("rejects generic name-only pages and matches to unrelated LinkedIn profiles", () => {
    expect(classifyResearchHit(make("https://news.example/archive", "Garth Moulton",
      "Garth Moulton was a guest. A different company hosted this event. ".repeat(3)), profile, name, company)).toBeNull();
    expect(classifyResearchHit(make("https://conference.example/garth-moulton-other",
      "Garth Moulton event speaker", "This is a generic short guest note."), profile, name, "")).toBeNull();
  });
  it("does not let one publisher dominate the first selection pass or multiply mirrored text", () => {
    const docs = Array.from({ length: 7 }, (_, i) => ({
      url: "https://publisher.example/a/" + i,
      title: "Article " + i,
      text: body + " Document " + i + " discusses different independent projects.",
      attribution: "name_and_company" as const, score: 70,
    }));
    const interview = { ...docs[0], url: "https://podcast.example/episode",
      title: "Independent interview", text: "Interview transcript about executive leadership and product decisions. ".repeat(6) };
    const selected = selectDiverseResearchDocuments([...docs, interview], 4);
    expect(selected).toHaveLength(4);
    expect(selected.filter(d => new URL(d.url).hostname === "publisher.example")).toHaveLength(3);
    expect(selected.some(d => d.url === interview.url)).toBe(true);
  });
});
