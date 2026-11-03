import { describe, expect, it } from "vitest";
import { selectAutoCouncilSpeakers, autoCouncilPrompt } from "./council-auto-routing";
import { splitCouncilSpeakers } from "../../components/mp/council-speaker-response";

describe("adaptive council speakers", () => {
  it("routes SaaS product questions to product leadership instead of marketers", () => {
    const speakers = selectAutoCouncilSpeakers("We need an API integration for our SaaS product app");
    expect(speakers[0].id).toBe("product");
    expect(speakers.length).toBeLessThanOrEqual(3);
  });
  it("changes specialists as the conversation changes", () => {
    const product = selectAutoCouncilSpeakers("Design our software platform and API");
    const investor = selectAutoCouncilSpeakers("Fundraising and investor venture capital pitch");
    expect(product.map(x => x.id)).not.toEqual(investor.map(x => x.id));
    expect(investor[0].id).toBe("investor");
  });
  it("returns useful fallback specialists and never exceeds its limit", () => {
    expect(selectAutoCouncilSpeakers("Thoughts?", 5).map(x => x.id)).toEqual(["ceo", "research"]);
    expect(selectAutoCouncilSpeakers("sales pricing marketing product risk branding funding", 2)).toHaveLength(2);
  });
  it("labels expert simulations and prohibits invented identities", () => {
    const prompt = autoCouncilPrompt(selectAutoCouncilSpeakers("marketing campaigns"));
    expect(prompt).toContain("AI simulations");
    expect(prompt).toContain("### Council synthesis");
    expect(prompt).toContain("never invent professional identities");
  });
  it("splits each simulated professional's contribution into distinct persistent chat cards", () => {
    const parsed = splitCouncilSpeakers("### Chief Marketing Strategist · AI specialist\nTest messaging.\n### CFO & Financial Analyst · AI specialist\nValidate margin.\n### Council synthesis · AI summary\nRun a small trial.");
    expect(parsed).toHaveLength(3);
    expect(parsed[0].speaker).toBe("Chief Marketing Strategist");
    expect(parsed[1].content).toBe("Validate margin.");
    expect(parsed[2].kind).toBe("summary");
  });
  it("does not turn ordinary bot messages into fake speakers", () => {
    expect(splitCouncilSpeakers("Here's my answer, no expert selected.")).toEqual([]);
  });
});
