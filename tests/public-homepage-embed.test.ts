import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildQuickMindmap, completeEmbedMindprint, makeEmbedMindprint } from "../src/lib/mindprint/embed-mindmap";
import type { AutofillResult } from "../src/lib/mindprint/autofill.functions";

describe("public homepage Mindprint embed", () => {
  it("renders the actual homepage scanner without requiring a private unlock", () => {
    const file = readFileSync(resolve(import.meta.dirname, "../src/routes/embed.mindprint.tsx"), "utf8");
    expect(file).toContain("PublicMindprintEmbed");
    expect(file).not.toContain("checkUnlocked");
    expect(file).not.toContain("redirect({ to: \"/unlock\"");
  });
  it("uses the public endpoint and six evidence-aware report lenses", () => {
    const embed = readFileSync(resolve(import.meta.dirname, "../src/components/mp/public-mindprint-embed.tsx"), "utf8");
    expect(embed).toContain('/api/public/mindprint?action=scan');
    for (const label of ["Communication", "Thinking", "Decisions", "Trust", "Priorities", "Leadership"]) {
      expect(embed).toContain('label: "' + label + '"');
    }
    expect(embed).toContain("Evidence-backed observation");
    expect(embed).toContain("Evidence gap");
    expect(embed).toContain("sourceUrl");
    expect(embed).toContain("no access code");
  });

  it("does not advertise a successful save without a server result", () => {
    const file = readFileSync(resolve(import.meta.dirname, "../src/components/mp/public-scan-funnel.tsx"), "utf8");
    expect(file).toContain("setSaved(Boolean(r.saved))");
    expect(file).toContain("<PublicQuickMindmap map={map} />");
    expect(file).toMatch(/permission.*save.*Mindprint research intake/i);
  });
  it("visualizes attributable professional evidence, but not missing personality traits", () => {
    const url = "https://www.linkedin.com/in/verified-sample";
    const source: AutofillResult = {
      ok: true, name: "Verified Sample", company: "Operations", role: "Director", headline: "",
      about: "", posts: [], searched: 1, dossier: null, photoUrl: null,
      sources: [{ kind: "linkedin", url, title: "Public sample",
        excerpts: ["Our team documents the process, measures the results using data, and reviews outcomes before deciding on changes. We prefer transparent collaboration and carefully recorded decisions."] }],
    };
    const person = completeEmbedMindprint(makeEmbedMindprint(url, source, "2026-10-31T12:00:00Z", "test_mp"));
    const map = buildQuickMindmap(person, false);
    expect(map.nodes).toHaveLength(6);
    expect(map.name).toBe("Verified Sample");
    expect(map.nodes.every(n => n.evidenceCount > 0 || /Not enough attributed material/.test(n.detail))).toBe(true);
    expect(map.saved).toBe(false);
  });
});
