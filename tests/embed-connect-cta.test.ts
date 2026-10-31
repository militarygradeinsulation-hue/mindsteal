import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const embed = readFileSync(new URL("../src/routes/embed.mindprint.tsx", import.meta.url), "utf8");

describe("Mindprint post-scan Aetheris connection", () => {
  it("shows the shared connection CTA inside the completed report only", () => {
    expect(embed).toContain("{map ? <section");
    expect(embed).toContain("Connect With Us to See How These Work Together");
    expect(embed).toContain("https://aetheris-research.lovable.app/connect");
  });

  it("notifies the approved Aetheris parent only after a saved Mindprint is ready", () => {
    expect(embed).toContain('type: "aetheris:mindprint-completed"');
    expect(embed).toContain('"https://aetheris-research.lovable.app"');
    expect(embed).toContain("window.parent.postMessage");
    expect(embed).toContain("setMap({ ...buildQuickMindmap(savedPerson");
  });

  it("does not claim an automatic transfer of private Mindprint data", () => {
    expect(embed).toContain("Your Mindprint scan is not shared automatically.");
    expect(embed).toContain('target="_blank" rel="noopener noreferrer"');
  });
});
