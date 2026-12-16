import { describe, expect, it } from "vitest";
import { godsEyeBrain, godsEyeLock, godsEyeRehearsal } from "./godseye-brain";
import { buildIntelligenceScene } from "./intelligence-view";
import { sampleProfile } from "../../../tests/report-ui/intelligence-view-sample";
import type { Mindprint } from "./types";
const mindprint = sampleProfile as unknown as Mindprint;

describe("Omni View brain live data", () => {
  it("uses only the Mindprint's own source-traceable records, placed in zones", () => {
    const live = godsEyeBrain(mindprint, new Date("2026-12-15T12:00:00Z"));
    const scene = buildIntelligenceScene(mindprint, []);
    expect(live.nodes[0].id).toBe("core");
    expect(live.nodes.length - 2).toBe(Math.min(32, scene.records.filter((r) => r.provenance !== "synthetic demo").length));
    expect(live.subject).toBe(mindprint.subject.name.toUpperCase());
    expect(live.nodes[1].id).toBe("intake");
    for (const n of live.nodes.slice(2)) {
      expect(scene.records.some((r) => r.id === n.id)).toBe(true);
      expect(n.read).toMatch(/Lit by/);
      expect(Math.abs(n.p[0])).toBeLessThan(1.2);
    }
    const ids = new Set(live.nodes.map((n) => n.id));
    expect(live.links.every(([a, b]) => ids.has(a) && ids.has(b))).toBe(true);
    expect(JSON.stringify(live)).not.toMatch(/Dana Whitfield|Northline Freight|Keystone 3PL/);
  });
});
it("lock and rehearsal use only real counts and cited hypotheses", () => {
  const lock = godsEyeLock(mindprint);
  expect(lock.found).toBe(mindprint.sources.length);
  expect(lock.res[0]).toEqual(["Saved captures", String(mindprint.sources.length), 1]);
  expect(Number(lock.lock)).toBeLessThanOrEqual(1);
  expect(lock.sources).toHaveLength(mindprint.sources.length);
  expect(lock.sources.every((x) => ["LOCKED", "CUT", "BLOCKED"].includes(x.status) && x.why)).toBe(true);
  const reh = godsEyeRehearsal(mindprint);
  if (reh) {
    expect(reh.seg.map((s) => s.k)).toEqual(["OPEN", "PROBLEM", "OFFER", "PROOF", "ASK"]);
    for (const s of reh.seg) { expect(s.opts[0].r).toBe("a"); expect(reh.draft[s.k]).toBe(s.opts[0].id); }
  }
  // Without hypotheses the track is built from saved records, each quoted and sourced.
  const rec = godsEyeRehearsal({ ...mindprint, dossier: undefined } as Mindprint)!;
  expect(rec.hypotheses).toBe(0);
  expect(rec.basis).toMatch(/SAVED RECORDS/);
  const greens = rec.seg.flatMap((x) => x.opts).filter((o) => o.r === "g");
  expect(greens.length).toBeGreaterThan(0);
  expect(greens.every((o) => o.cite.startsWith("Record ·") && o.says.startsWith("“"))).toBe(true);
});
it("writes the sample's live payload for the browser check", async () => {
  const { writeFileSync } = await import("node:fs");
  if (process.env.GEV_DUMP) writeFileSync(process.env.GEV_DUMP, JSON.stringify({ ...godsEyeBrain(mindprint), lock: godsEyeLock(mindprint), rehearsal: godsEyeRehearsal(mindprint), name: mindprint.subject.name, maxYear: 2026, back: "/" }));
});
it("builds a rehearsal from cited hypotheses", async () => {
  const { secondDecision } = await import("../../../tests/report-ui/intelligence-view-sample");
  const cite = { text: secondDecision, sourceUrl: "https://example.org/operations" };
  const inf = (category: string, claim: string, probability: number) => ({ category, claim, probability, reasoning: "", chain: [], supporting: [cite], contradicting: [], wouldChangeIf: "A budget increase", basis: "direct" as const, prediction: "Asks how the plan fits the budget" });
  const withHyp = { ...mindprint, dossier: { ...mindprint.dossier!, inferences: [inf("decision", "Changes plans when costs exceed budget", 72), inf("proof", "Checks supply costs against the planned budget", 66)] } } as Mindprint;
  const reh = godsEyeRehearsal(withHyp);
  expect(reh?.seg.find((s) => s.k === "OFFER")?.opts[1]).toMatchObject({ r: "g", cite: "H-01 · 72%", says: "Watch for: Asks how the plan fits the budget" });
  if (process.env.GEV_DUMP) { const { writeFileSync, readFileSync } = await import("node:fs"); const d = JSON.parse(readFileSync(process.env.GEV_DUMP, "utf8")); d.rehearsal = reh; writeFileSync(process.env.GEV_DUMP, JSON.stringify(d)); }
});
