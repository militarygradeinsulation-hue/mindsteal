import { describe, expect, it } from "vitest";
import { matchQuotes, omniCoverage, quoteBank, sentenceLength, type BankQuote } from "./omni-coverage";
import { tabCode, tabKeyTarget } from "@/components/mp/omni/omni-tabs";
import { sampleProfile } from "../../../tests/report-ui/intelligence-view-sample";
import type { Mindprint } from "./types";

// Synthetic fixture only (example.org sources, invented "Example" names). No real person.
const mp = sampleProfile as Mindprint;
const now = new Date("2026-12-16T00:00:00Z");

describe("quoteBank", () => {
  it("returns only quotes found word for word in a source tied to the person", () => {
    const bank = quoteBank(mp);
    const texts = new Map(mp.sources.map(s => [s.id, s.text ?? ""]));
    expect(bank.length).toBeGreaterThan(0);
    for (const q of bank) expect(texts.get(q.sourceId)).toContain(q.text);
    expect(bank.some(q => q.text.includes("invented an unsupported"))).toBe(false);
  });
  it("cites the bound source url, never the stale evidence url", () => {
    for (const q of quoteBank(mp)) expect(q.url ?? "").not.toContain("incorrect.example");
  });
  it("is empty for a profile with no sources", () => {
    expect(quoteBank({ ...mp, sources: [], evidence: [] } as Mindprint)).toEqual([]);
  });
});

describe("omniCoverage", () => {
  const c = omniCoverage(mp, null, [], now);
  it("counts real records", () => {
    expect(c.sources.saved).toBe(mp.sources.length);
    expect(c.sources.bound).toBeLessThanOrEqual(c.sources.saved);
    expect(c.quotes.total).toBe(quoteBank(mp, 400).length);
    expect(c.hypotheses.cited).toBe(0);
  });
  it("marks hypothesis screens as missing with a working next step", () => {
    for (const s of ["lab", "voice", "proof", "rehearse"] as const) {
      expect(c.screens[s].ok).toBe(false);
      expect(c.screens[s].missing.length).toBeGreaterThan(10);
      expect(c.screens[s].steps).toContain("research");
      expect(c.screens[s].reqs.every(r => Number.isFinite(r.have) && r.need > 0)).toBe(true);
    }
    expect(c.screens.lab.steps).toContain("loop");
  });
  it("offers Rebuild only when a source has enough text to analyse", () => {
    const long = { ...mp, sources: mp.sources.map(s => ({ ...s, text: (s.text ?? "") + " " + "Delivery capacity planning review. ".repeat(10) })) } as Mindprint;
    expect(omniCoverage(long, null, [], now).screens.lab.steps).toContain("rebuild");
  });
  it("explains hidden drafts when analysis produced uncited hypotheses", () => {
    const drafted = { ...mp, dossier: { ...mp.dossier!, inferences: [{ key: "x", claim: "Prefers written plans.", evidence: ["Not a quote from any source."], confidence: 50 }] } } as unknown as Mindprint;
    const d = omniCoverage(drafted, null, [], now);
    expect(d.hypotheses.drafted).toBe(1);
    expect(d.hypotheses.cited).toBe(0);
    expect(d.screens.lab.missing).toMatch(/drafted 1 hypotheses/);
  });
  it("reports identity screens as ready when a bound source exists", () => {
    if (c.sources.bound > 0) expect(c.screens.lock.ok).toBe(true);
  });
});

describe("quote tools", () => {
  const q = (text: string): BankQuote => ({ id: text, text, sourceId: "s", host: "example.org", name: "Doc", voice: true, signals: [] });
  it("matchQuotes returns shared terms, best first", () => {
    const r = matchQuotes("budget for delivery capacity", [q("Supply costs exceeded our budget."), q("Delivery capacity and budget were the constraint."), q("Unrelated sentence here.")]);
    expect(r[0].q.text).toContain("Delivery capacity");
    expect(r.map(x => x.q.text)).not.toContain("Unrelated sentence here.");
  });
  it("matchQuotes is empty for an empty line", () => { expect(matchQuotes("", [q("Anything")])).toEqual([]); });
  it("sentenceLength averages words per sentence", () => {
    expect(sentenceLength("One two three. Four five six seven eight.")).toBe(4);
    expect(sentenceLength("")).toBe(0);
  });
});

describe("Omni View tabs", () => {
  it("codes match the keyboard shortcuts", () => {
    expect(["all", "proof", "lock", "mirror"].map((k, i) => tabCode(k, i === 3 ? 10 : i))).toEqual(["00", "PR", "01", "09"]);
  });
  it("arrow, Home and End keys wrap across the tab list", () => {
    expect(tabKeyTarget("ArrowRight", 10, 11)).toBe(0);
    expect(tabKeyTarget("ArrowLeft", 0, 11)).toBe(10);
    expect(tabKeyTarget("Home", 5, 11)).toBe(0);
    expect(tabKeyTarget("End", 5, 11)).toBe(10);
    expect(tabKeyTarget("a", 5, 11)).toBeNull();
  });
});
