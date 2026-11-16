import { describe, expect, it } from "vitest";
import { extractEvidence } from "./extract";
import { autofillTargetKey, mergeAutofillText, mergeAutomaticExpansions, mergeCapturedText, mergeResearchSources } from "./source-refresh";
import type { SourceDocument } from "./types";

const intro = "Our team delivers measurable customer results.";
const education = "I learned systems architecture and led the platform migration.";
const source = (overrides: Partial<SourceDocument> = {}): SourceDocument => ({
  id: "saved-profile", type: "linkedin_manual", name: "Saved LinkedIn profile",
  url: "https://www.linkedin.com/in/person/", date: "2026-11-01",
  text: intro, observationType: "observed", reliability: 0.8, ...overrides,
});

describe("research source refresh", () => {
  it("promotes a saved search preview into a full page and extracts new evidence", () => {
    const preview = source({
      id: "preview", url: "https://publisher.example.com/interview",
      name: "Search result corroboration: Interview about operations",
      type: "article", text: "A public search listing for a professional.",
    });
    const full = source({
      id: "new-retrieval", url: preview.url, type: "article",
      name: "Exact-profile-linked page: Interview about operations",
      text: "The executive described system architecture and team decisions. " +
        "Our team tests each operational assumption before approving a rollout.",
    });
    const erroneousPreviewEvidence = extractEvidence([{ ...preview, name: "Wrongly accepted preview" }]);
    const result = mergeResearchSources([preview], erroneousPreviewEvidence, [full]);
    expect(result).toMatchObject({ added: 0, refreshed: 1 });
    expect(result.sources).toHaveLength(1);
    expect(result.sources[0]).toMatchObject({ id: preview.id, name: full.name, text: full.text });
    expect(result.evidence.length).toBeGreaterThan(0);
    expect(result.evidence.every(e => e.sourceId === preview.id && e.sourceName === full.name)).toBe(true);
    expect(result.evidence.every(e => full.text.includes(e.rawExcerpt))).toBe(true);
  });

  it("does not downgrade a retrieved page when search later returns only a preview", () => {
    const full = source({
      name: "Public publisher page", url: "https://publisher.example.com/interview",
      text: education,
    });
    const preview = source({
      id: "short-search", name: "Search result corroboration: Public publisher page",
      url: full.url, text: "Search snippet with unverified content.",
    });
    const evidence = extractEvidence([full]);
    const result = mergeResearchSources([full], evidence, [preview]);
    expect(result.sources).toEqual([full]);
    expect(result.evidence).toEqual(evidence);
    expect(result).toMatchObject({ added: 0, refreshed: 0 });
  });

  it("refreshes richer text from the same URL under the saved source ID", () => {
    const saved = source();
    const result = mergeResearchSources([saved], extractEvidence([saved]), [source({
      id: "new-adapter-id", url: "https://www.linkedin.com/in/person",
      text: `${intro}\n\n${education}`,
    })]);
    expect(result.sources).toEqual([{ ...saved, text: `${intro}\n\n${education}` }]);
    expect(result).toMatchObject({ added: 0, refreshed: 1 });
    expect(result.evidence.some(record => record.sourceId === saved.id && record.rawExcerpt === education)).toBe(true);
    expect(result.evidence.every(record => record.sourceId === saved.id)).toBe(true);
  });

  it("keeps richer captured text and saved evidence after short, empty or absent results", () => {
    const saved = source({ text: `${intro}\n\n${education}` });
    const evidence = extractEvidence([saved]);
    for (const incoming of [[source({ text: intro })], [source({ text: " \n " })], []]) {
      const result = mergeResearchSources([saved], evidence, incoming);
      expect(result.sources).toEqual([saved]);
      expect(result.evidence).toEqual(evidence);
      expect(result).toMatchObject({ added: 0, refreshed: 0 });
    }
  });

  it("retains complementary older text when a fresh capture contains different excerpts", () => {
    const saved = source();
    const result = mergeResearchSources([saved], extractEvidence([saved]), [source({ text: education })]);
    expect(result.sources[0].text).toBe(`${intro}\n\n${education}`);
    expect(result.evidence.map(record => record.rawExcerpt)).toContain(intro);
    expect(result.evidence.map(record => record.rawExcerpt)).toContain(education);
    expect(saved.text).toBe(intro);
  });

  it("deduplicates repeated sources and excerpts while preserving saved evidence metadata", () => {
    const saved = source();
    const original = extractEvidence([saved])[0];
    const annotated = { ...original, id: "saved-evidence-id", confidence: 0.99, signals: ["manual-annotation"] };
    const incoming = source({ id: "fresh-id", text: `${intro}\n\n${education}` });
    const first = mergeResearchSources([saved], [annotated], [incoming, { ...incoming, id: "duplicate-id" }]);
    const second = mergeResearchSources(first.sources, first.evidence, [incoming]);
    expect(second.sources).toHaveLength(1);
    expect(second.evidence).toEqual(first.evidence);
    expect(second).toMatchObject({ added: 0, refreshed: 0 });
    expect(second.evidence.filter(record => record.rawExcerpt === intro)).toHaveLength(1);
    expect(second.evidence.find(record => record.rawExcerpt === intro)).toMatchObject({
      id: "saved-evidence-id", confidence: 0.99,
      signals: expect.arrayContaining(["manual-annotation", ...original.signals]),
    });
  });

  it("preserves manual source text and provenance alongside an observed refresh", () => {
    const manual = source({ id: "manual-profile", observationType: "user_provided", text: "My manually edited profile and notes." });
    const observed = source({ id: "observed-profile", text: intro });
    const first = mergeResearchSources([manual], extractEvidence([manual]), [observed]);
    const second = mergeResearchSources(first.sources, first.evidence, [source({ id: "fresh-id", text: `${intro}\n\n${education}` })]);
    expect(second.sources[0]).toEqual(manual);
    expect(second.sources[1]).toMatchObject({ id: observed.id, observationType: "observed", text: `${intro}\n\n${education}` });
    expect(second.sources).toHaveLength(2);
    expect(second).toMatchObject({ added: 0, refreshed: 1 });
  });

  it("does not append the same unlinked uploaded text on every merge", () => {
    const saved = source({ url: undefined, type: "profile_export", observationType: "user_provided" });
    const result = mergeResearchSources([saved], extractEvidence([saved]), [source({ ...saved, id: "upload-again" })]);
    expect(result.sources).toEqual([saved]);
    expect(result).toMatchObject({ added: 0, refreshed: 0 });
  });

  it("keeps text merges stable when excerpts overlap or whitespace changes", () => {
    expect(mergeCapturedText(`${intro}\n\n${education}`, intro)).toBe(`${intro}\n\n${education}`);
    const partial = `${education}\n\nWe prioritize customer outcomes.`;
    const merged = mergeCapturedText(`${intro}\n\n${education}`, partial);
    expect(merged).toBe(`${intro}\n\n${education}\n\nWe prioritize customer outcomes.`);
    expect(mergeCapturedText(merged, partial)).toBe(merged);
    expect(mergeCapturedText(intro, intro.replaceAll(" ", "  "))).toBe(intro);
  });
});

describe("automatic expansion refresh", () => {
  const expansion = { type: "website" as const, name: "Public bio", url: "https://example.com/bio", text: intro, auto: true };

  it("refreshes an automatic same-URL entry and keeps fuller content after a shorter refresh", () => {
    const refreshed = mergeAutomaticExpansions([expansion], [{ ...expansion, text: `${intro}\n\n${education}` }]);
    expect(refreshed).toEqual([{ ...expansion, text: `${intro}\n\n${education}` }]);
    expect(mergeAutomaticExpansions(refreshed, [expansion])).toEqual(refreshed);
  });

  it("preserves manual and user-edited entries while still adding new sources", () => {
    const manual = { ...expansion, text: "Operator corrected and verified this text.", auto: false };
    const incoming = { ...expansion, text: `${intro}\n\n${education}` };
    const fresh = { ...expansion, url: "https://example.com/another-bio" };
    expect(mergeAutomaticExpansions([manual], [incoming, fresh])).toEqual([manual, fresh]);
    const pasted = { ...manual, auto: undefined };
    expect(mergeAutomaticExpansions([pasted], [incoming])).toEqual([pasted]);
  });

  it("removes only prior automatic expansions when research succeeds for another target", () => {
    const manual = { ...expansion, url: "https://example.com/manual", auto: false };
    const fresh = { ...expansion, url: "https://example.com/other-person", text: education };
    expect(mergeAutomaticExpansions([expansion, manual], [fresh], true)).toEqual([manual, fresh]);
    expect(mergeAutomaticExpansions([expansion, manual], [], true)).toEqual([manual]);
    expect(mergeAutomaticExpansions([expansion, manual], [], false)).toEqual([expansion, manual]);
  });
});

describe("automatic profile and post text refresh", () => {
  it("refreshes untouched automatic text and retains it after a shorter result", () => {
    const first = mergeAutofillText({ text: "", auto: false }, intro);
    const second = mergeAutofillText(first, `${intro}\n\n${education}`);
    expect(second).toEqual({ text: `${intro}\n\n${education}`, auto: true });
    expect(mergeAutofillText(second, intro)).toEqual(second);
  });

  it("preserves pasted text and operator edits on another automatic fetch", () => {
    const edited = { text: "Operator corrected this profile.", auto: false };
    expect(mergeAutofillText(edited, `${intro}\n\n${education}`)).toBe(edited);
    expect(mergeAutofillText({ text: "", auto: false }, intro)).toEqual({ text: intro, auto: true });
  });

  it("replaces automatic text for a different target instead of retaining or combining people", () => {
    const current = mergeAutofillText({ text: "", auto: false }, intro, "person-a");
    expect(mergeAutofillText(current, education, "person-b")).toEqual({ text: education, auto: true, sourceKey: "person-b" });
    expect(mergeAutofillText(current, "", "person-b")).toEqual({ text: "", auto: true, sourceKey: "person-b" });
    expect(mergeAutofillText(current, `${intro}\n\n${education}`, "person-a").text).toBe(`${intro}\n\n${education}`);
    expect(mergeAutofillText({ ...current, auto: false }, education, "person-b").text).toBe(intro);
  });

  it("normalizes LinkedIn profile identity independently of tracking, case and trailing slashes", () => {
    const key = autofillTargetKey("https://www.linkedin.com/in/Person-A/", "Person A", "Example");
    expect(autofillTargetKey("https://linkedin.com/in/person-a?utm_source=share#about", "Different headline", "")).toBe(key);
    expect(autofillTargetKey("https://linkedin.com/in/person-b", "Person A", "Example")).not.toBe(key);
    expect(autofillTargetKey("", " Person   A ", " EXAMPLE ")).toBe(autofillTargetKey("", "person a", "example"));
  });
});
