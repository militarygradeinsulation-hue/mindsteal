import { describe, expect, it } from "vitest";
import { iModelPdfBlocks, iModelPdfFile } from "./i-model-pdf";

const data = {
  exportedAt: "2026-12-19T00:00:00Z", profileUpdated: "2026-12-18T00:00:00Z",
  guide: ["Cite the source ID."], identity: { name: "Dana Example", role: "Coordinator" },
  brainSignature: { code: "HIF1[EV]:abc", note: "Not measured activity.", terms: [{ code: "EV", label: "Evidence", description: "Checks facts.", supporting: [{ source: "S1", passage: "Show me the numbers." }] }] },
  professionalSummary: "Coordinates operations.",
  lifeTrail: [{ period: "2025", title: "Joined Example Co", event: "Started as coordinator.", source: "S1" }],
  hypotheses: [{ lens: "Decisions", interpretation: "Wants proof first.", supporting: [{ passage: "Show me the numbers.", url: "https://example.org/a" }], contrary: [] }],
  evidence: [{ id: "E1", source: "S1", category: "trust", passage: "Show me the numbers." }],
  sources: [{ ref: "S1", name: "Example interview", type: "article", captureDate: "2026-12-01", url: "https://example.org/a" }],
};

describe("I Model PDF", () => {
  it("lays the profile out as readable sections, not JSON lines", () => {
    const blocks = iModelPdfBlocks(data);
    const text = blocks.map(b => b.text).join("\n");
    expect(blocks[0]).toEqual({ kind: "title", text: "I Model: Dana Example" });
    for (const h of ["How to use this file", "Saved profile", "Human intelligence formula", "4D Life Trail", "Interpretations to check", "Source passages by topic", "Source index"])
      expect(blocks.some(b => b.kind === "heading" && b.text === h)).toBe(true);
    expect(text).toContain("Supports: \u201cShow me the numbers.\u201d");
    expect(text).not.toMatch(/[{}]"/);
  });
  it("produces a PDF file named after the export", async () => {
    const f = iModelPdfFile(data, "I-Model-Dana-Example-2026-12-19.txt");
    expect(f.name).toBe("I-Model-Dana-Example-2026-12-19.pdf");
    expect(f.type).toBe("application/pdf");
    expect(new TextDecoder().decode(new Uint8Array(await f.arrayBuffer())).startsWith("%PDF-1.4")).toBe(true);
  });
});
