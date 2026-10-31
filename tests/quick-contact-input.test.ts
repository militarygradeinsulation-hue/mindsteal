import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
const server = readFileSync(new URL("../src/lib/mindprint/public-funnel.server.ts", import.meta.url), "utf8");
const homepage = readFileSync(new URL("../src/components/mp/public-scan-funnel.tsx", import.meta.url), "utf8");
const embedded = readFileSync(new URL("../src/components/mp/public-mindprint-embed.tsx", import.meta.url), "utf8");

describe("short paste and URL input methods", () => {
  for (const [location, source] of [["homepage", homepage], ["Aetheris embed", embedded]] as const) {
    it(location + " defaults to quick paste with an alternate LinkedIn URL", () => {
      expect(source).toContain('useState<"paste"');
      expect(source).toContain("Quick Paste");
      expect(source).toContain("LinkedIn URL");
      expect(source).toContain("Paste LinkedIn contact info");
      expect(source).toContain("profileText.trim()");
      expect(source).toContain('url: inputMode');
      expect(source).toContain('consent:');
    });
  }
  it("accepts paste-only contacts without inventing a profile URL", () => {
    expect(server).toContain('url: z.string().trim().max(500).optional().default("")');
    expect(server).toContain("parseContactPaste(suppliedText)");
    expect(server).toContain("url ||");
    expect(server).toContain('saveMessage: "Quick contact preview created.');
    expect(server).toContain('const quotaIdentity = url || "provided:"');
  });
  it("does not turn a short bio into a paid or verified personality assessment", () => {
    expect(server).toContain('const report = createPublicReport(id, url || "", result, now)');
    expect(server).toContain("if (!report.preview.unlockEligible)");
  });
});
