import { describe, expect, it, vi } from "vitest";
import { DAILY_SCANS, handleRoomScan, mindprintFromResearch, ORDER_PREFIX, runRoomScan } from "./room-scan.server";
import type { AutofillResult } from "./autofill.functions";

const id = "0d985790-b184-4cf9-a1a6-1b2e1fe65f40";
const order = { url: "linkedin.com/in/jane-example", name: "", company: "", role: "", goal: "Understand" };
const text = "I always start with the crew and the schedule. We decided to cut two suppliers because the numbers did not hold. I tell every manager to write the decision down.";
const found = (o: Partial<AutofillResult> = {}): AutofillResult => ({ ok: true, name: "Jane Example", role: "CEO", company: "Example Co", headline: "", about: "", posts: [], searched: 1, dossier: null, photoUrl: null,
  sources: [{ url: "https://example.org/interview", title: "Jane Example interview", kind: "article", excerpts: [text] } as never], ...o });
function database(rows: Record<string, { state: Record<string, unknown>; updated_at: string }>) {
  const saved: unknown[] = [];
  const from = () => {
    const tests: ((k: string) => boolean)[] = []; let patch: Record<string, unknown> | null = null;
    const run = () => { const keys = Object.keys(rows).filter(k => tests.every(t => t(k))); if (patch) keys.forEach(k => Object.assign(rows[k], patch)); return keys.map(k => ({ id: k, ...rows[k] })); };
    const q: Record<string, unknown> = {
      select: () => q, update: (p: Record<string, unknown>) => { patch = p; return q; },
      eq: (c: string, v: string) => { tests.push(k => (c === "id" ? k === v : rows[k].updated_at === v)); return q; },
      like: (_: string, v: string) => { tests.push(k => k.startsWith(v.slice(0, -1))); return q; }, gte: (_: string, v: string) => { tests.push(k => rows[k].updated_at >= v); return q; },
      maybeSingle: async () => ({ data: run()[0] ?? null, error: null }), then: (ok: (r: unknown) => void) => ok({ data: run(), error: null }),
    };
    return q;
  };
  return { rows, saved, from, rpc: async (_: string, a: { p_delta: unknown }) => { saved.push(a); return { data: { ok: true }, error: null }; } };
}
const queued = () => ({ [ORDER_PREFIX + id]: { state: { status: "queued", order }, updated_at: new Date().toISOString() } });

describe("control room scan", () => {
  it("runs one queued order once and adds only the new profile to the owner's vault", async () => {
    const db = database(queued()), look = vi.fn(async () => found());
    expect(await runRoomScan(db, id, look)).toBe("done");
    expect(await runRoomScan(db, id, look)).toBe("nothing");
    expect(look).toHaveBeenCalledTimes(1);
    const { p_id, p_delta } = db.saved[0] as { p_id: string; p_delta: { fields: unknown[]; lists: { key: string; edits: { id: string; before?: unknown; value: { subject: { name: string }; evidence: unknown[] } }[]; order: string[] }[] } };
    expect(p_id).toBe("owner"); expect(p_delta.fields).toEqual([]); expect(p_delta.lists).toHaveLength(1);
    expect(p_delta.lists[0].edits).toHaveLength(1); expect(p_delta.lists[0].edits[0]).not.toHaveProperty("before");
    expect(p_delta.lists[0].edits[0].value.subject.name).toBe("Jane Example");
    expect(db.rows[ORDER_PREFIX + id].state).toMatchObject({ status: "done", name: "Jane Example", mindprintId: p_delta.lists[0].order[0] });
  });
  it("records why a scan failed and saves nothing", async () => {
    for (const r of [found({ ok: false, error: "No provider" }), found({ sources: [] })]) {
      const db = database(queued());
      expect(await runRoomScan(db, id, async () => r)).toBe("failed");
      expect(db.saved).toEqual([]); expect(db.rows[ORDER_PREFIX + id].state.note).toBeTruthy();
    }
  });
  it("stops at the daily limit and refuses an order without an identity", async () => {
    const many = Object.fromEntries(Array.from({ length: DAILY_SCANS }, (_, i) => [ORDER_PREFIX + i, { state: { status: "done" }, updated_at: new Date().toISOString() }])), look = vi.fn(async () => found());
    const full = database({ ...queued(), ...many });
    expect(await runRoomScan(full, id, look)).toBe("failed"); expect(full.rows[ORDER_PREFIX + id].state.note).toMatch(/Daily limit/);
    const bad = database({ [ORDER_PREFIX + id]: { state: { status: "queued", order: { ...order, url: "", name: "Jane Example" } }, updated_at: "2026-12-24" } });
    expect(await runRoomScan(bad, id, look)).toBe("failed"); expect(look).not.toHaveBeenCalled();
  });
  it("never uses a search listing as profile text", () => {
    const listing = { url: "https://www.linkedin.com/in/jane-example", title: "Search result corroboration: Jane", kind: "linkedin", excerpts: ["Jane Example CEO at Example Co, decades of experience."] } as never;
    expect(() => mindprintFromResearch(order, found({ sources: [listing] }), "mp_1", new Date().toISOString())).toThrow(/no text/);
  });
  it("answers 404 to a bad id", async () => { expect((await handleRoomScan(new Request("https://x", { method: "POST", body: '{"id":"x"}' }))).status).toBe(404); });
});
