import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const source = (path: string) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

describe("Scan runtime reliability", () => {
  it("never imports unavailable Node network sockets into the Cloudflare research reader", () => {
    const reader = source("src/lib/mindprint/aetheris-internal-reader.server.ts");
    expect(reader).toContain('redirect: "manual"');
    expect(reader).toContain("export async function fetchPublicHtml(");
    expect(reader).toContain("controller.abort()");
    expect(reader).not.toMatch(/from "node:(?:https|http|dns|net)"/);
  });

  it("returns first-pass person sources without waiting on company competitors or deep AI", () => {
    const autofill = source("src/lib/mindprint/autofill.functions.ts");
    expect(autofill).toContain("skipCompetitors: true, quickResearch: !data.forceRefresh && !data.deepResearch");
    expect(autofill).toContain('return concise("source_only")');
    expect(autofill).toContain("if (options.skipCompetitors) return result");
    expect(autofill).toContain("options.quickResearch ? 6 : 23");
    expect(autofill).toContain("budget: options.quickResearch ? 8 : 20");
    expect(autofill).toContain("publicResearchSearchConfigured(ring) || keylessEnabled");
    expect(autofill).toContain('doc.attribution !== "exact_linkedin"');
  });

  it("never waits on a separate competitor or headshot request when saving a Mindprint", () => {
    const scan = source("src/routes/_app.scan.tsx");
    const part = scan.slice(scan.indexOf("  async function run() {"), scan.indexOf("\n  function addBatch() {"));
    expect(part).toContain("setRunning(true); setAnalysisSnapshot(null);\n    try {");
    expect(part).toContain("const evidence = extractEvidence(used);");
    expect(part).toContain("await finishSavedScan();");
    expect(part).not.toContain("setTimeout(");
    expect(part).toContain("setRunning(false);");
    expect(part).toContain("toast.error(");
    expect(part).not.toContain("await researchCompetitors(");
    expect(part).not.toContain("await lookupPublicPhoto(");
    expect(scan).toContain("Find 3 competitors (optional)");
    expect(scan).toContain("Sync & Research Again (deep)");
    // One server request honors the chosen depth; no second deep pass is chained on save.
    expect(scan).toContain('deepResearch: depth !== "Quick Scan"');
    expect(scan).toContain('disabled={running || filling || (!hasContent && !pendingScan.current)}');
  });
});
