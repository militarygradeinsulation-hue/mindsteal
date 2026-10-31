import { describe, expect, it } from "vitest";
import {
  buildQuickMindmap, completeEmbedMindprint, makeEmbedMindprint, mergeEmbedSubmission,
} from "./embed-mindmap";
import type { AutofillResult } from "./autofill.functions";
import { SEED_STATE } from "./seed";

const url = "https://www.linkedin.com/in/authorized-profile";
const content: AutofillResult = {
  ok: true, name: "Example Operator", role: "Operations Manager", company: "Example Co",
  headline: "People, process and reliable outcomes", about: "", posts: [], searched: 1,
  dossier: null, photoUrl: null,
  sources: [{
    kind: "linkedin", url, title: "Authorized exact profile",
    excerpts: ["We document our decisions, review risk, and collaborate with our team. We measure results and compare our data in a weekly review. I lead operations by setting clear ownership and tracking changes."],
  }],
};

describe("website-embedded quick Mindprint", () => {
  it("builds an evidence-backed map with bounded, cited nodes", () => {
    const person = completeEmbedMindprint(makeEmbedMindprint(url, content, "2026-10-31T10:00:00Z", "mp_embed_test"));
    const map = buildQuickMindmap(person, true);
    expect(person.id).toBe("mp_embed_test");
    expect(person.sources[0].id).toBe("mp_embed_test_src_0");
    expect(person.evidence.length).toBeGreaterThan(0);
    expect(person.evidence.every(e => e.sourceId === "mp_embed_test_src_0")).toBe(true);
    expect(map.nodes).toHaveLength(6);
    expect(map.nodes.every(n => n.evidenceCount >= 0)).toBe(true);
    expect(map.name).toBe("Example Operator");
    expect(map.saved).toBe(true);
  });

  it("adds only one entry to the real Mindprint state, preserving existing data", () => {
    const person = completeEmbedMindprint(makeEmbedMindprint(url, content, "2026-10-31T10:00:00Z", "mp_embed_test"));
    const seed = { ...SEED_STATE, settings: { ...SEED_STATE.settings, aboutMe: "Protected owner notes" } };
    const first = mergeEmbedSubmission(seed, person, "2026-10-31T10:00:00Z");
    expect(first.created).toBe(true);
    expect(first.state.mindprints).toHaveLength(1);
    expect(first.state.mindprints[0].folder).toBe("Website submissions");
    expect(first.state.settings.aboutMe).toBe("Protected owner notes");
    expect(first.state.folders).toContain("Website submissions");
    const other = completeEmbedMindprint(makeEmbedMindprint(url, content, "2026-10-31T11:00:00Z", "mp_embed_duplicate"));
    const second = mergeEmbedSubmission(first.state, other, "2026-10-31T11:00:00Z");
    expect(second.created).toBe(false);
    expect(second.id).toBe("mp_embed_test");
    expect(second.state.mindprints).toHaveLength(1);
    expect(second.state.audit).toHaveLength(first.state.audit.length);
  });

  it("does not invent psychology for an empty profile", () => {
    const empty: AutofillResult = { ...content, sources: [] };
    const person = completeEmbedMindprint(makeEmbedMindprint(url, empty, "2026-10-31T10:00:00Z", "mp_empty"));
    const map = buildQuickMindmap(person, false);
    expect(map.signals).toBe(0);
    expect(map.coverage).toBe("limited");
    expect(map.nodes.every(n => n.evidenceCount === 0)).toBe(true);
    expect(map.nodes.every(n => n.sourceUrl === null)).toBe(true);
  });
});
