import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const embed = readFileSync(new URL("../src/components/mp/public-mindprint-embed.tsx", import.meta.url), "utf8");

describe("Mindprint post-scan Aetheris connection", () => {
  it("shows the shared connection CTA inside the completed report only", () => {
    expect(embed).toContain("{preview && <div id=\"mindprint-report\"");
    expect(embed).toContain("Connect X-Ray + Mindprint");
    expect(embed).toContain("https://aetheris-research.lovable.app/connect");
  });

  it("notifies the approved Aetheris parent only after a saved Mindprint is ready", () => {
    expect(embed).toContain('type: "aetheris:mindprint-completed"');
    expect(embed).toContain('"https://aetheris-research.lovable.app"');
    expect(embed).toContain("window.parent.postMessage");
    expect(embed).toContain("result.preview.evidenceCount > 0");
  });

  it("does not claim an automatic transfer of private Mindprint data", () => {
    expect(embed).toContain("Never transmit the name, profile URL");
    expect(embed).toContain('target="_blank" rel="noopener noreferrer"');
  });
});
