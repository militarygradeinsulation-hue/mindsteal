import { describe, expect, it } from "vitest";
import { extractEvidence, splitSentences } from "../src/lib/mindprint/extract";
import type { SourceDocument } from "../src/lib/mindprint/types";

describe("Mindprint source segmentation", () => {
  it("does not mistake names or employer fields for behavioral observations", () => {
    const text = [
      "Name: Mindprint QA Test",
      "Title: Research QA Lead",
      "Company: Mindprint Internal QA",
      "About: I oversee testing of scanner features and check evidence before approving releases.",
      "I evaluate workflow improvements using documented measurements and pilot tests.",
      "I coordinate the team to improve processes and make delivery accountable.",
    ].join("\n");
    const sources: SourceDocument[] = [{
      id: "qa-contact", type: "linkedin_manual", name: "User-provided professional text",
      text, date: "", observationType: "user_provided", reliability: .75,
    }];
    const evidence = extractEvidence(sources);
    expect(evidence.some(x => /^(?:name|title|company):/i.test(x.rawExcerpt))).toBe(false);
    expect(evidence.length).toBeGreaterThanOrEqual(3);
    expect(evidence.some(x => x.rawExcerpt.includes("pilot tests"))).toBe(true);
    expect(evidence.every(x => x.sourceId === "qa-contact")).toBe(true);
  });

  it("preserves separate achievements from a multiline LinkedIn About section", () => {
    const text = [
      "About my professional work:",
      "• I led cross-functional operations projects across finance and manufacturing.",
      "• I tested a pilot workflow and measured the results before rollout.",
      "• I reduced recurring delivery delays and documented the operational handoff.",
    ].join("\n");
    const sentences = splitSentences(text);
    expect(sentences.filter(s => s.startsWith("I "))).toHaveLength(3);
    expect(sentences.every(s => !s.includes("\n"))).toBe(true);
    const sources: SourceDocument[] = [{
      id: "profile", type: "linkedin_manual", name: "Authorized professional summary",
      text, date: "", observationType: "user_provided", reliability: 0.75,
    }];
    const result = extractEvidence(sources);
    expect(result.length).toBeGreaterThanOrEqual(3);
    expect(new Set(result.map(e => e.rawExcerpt)).size).toBe(result.length);
    expect(result.every(e => e.sourceId === "profile" && e.observationType === "user_provided")).toBe(true);
  });

  it("splits long unpunctuated bios without inventing words", () => {
    const sentence = "I manage systems and teams to improve operational delivery and measurable business outcomes";
    const original = Array.from({ length: 20 }, () => sentence).join(" ");
    const excerpts = splitSentences(original);
    expect(excerpts.length).toBeGreaterThan(1);
    expect(excerpts.every(e => e.length <= 620)).toBe(true);
    expect(excerpts.join(" ")).toBe(original);
  });

  it("does not count empty headings or tiny bullet markers as professional evidence", () => {
    const passages = splitSentences("## Career\n- CEO\n- Results\n- I built a scalable billing and automation system for client delivery.");
    expect(passages).toEqual(["I built a scalable billing and automation system for client delivery."]);
  });
});
