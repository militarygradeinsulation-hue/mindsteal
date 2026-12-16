import { beforeEach, describe, expect, it, vi } from "vitest";
const h = vi.hoisted(() => {
  const state = { mindprints: [{ id: "a", n: 1 }], reports: [] };
  const rpc = vi.fn();
  const row = { state, updated_at: "2026-12-16T10:00:00.000+00:00" };
  const chain: Record<string, unknown> = {};
  const self = () => chain;
  Object.assign(chain, { select: self, eq: self, update: vi.fn(self), maybeSingle: vi.fn(async () => ({ data: row, error: null })) });
  return { rpc, chain, db: { rpc, from: () => chain } };
});
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: h.db }));
import { dbAppliesDelta, writeOwnerVault } from "./vault-storage.server";
import { encodeVault } from "./vault-transport";

const delta = { fields: [], lists: [{ key: "mindprints", edits: [{ id: "a", before: { id: "a", n: 1 }, value: { id: "a", n: 2 } }], order: ["a"] }] };
describe("vault delta writes", () => {
  beforeEach(() => vi.clearAllMocks());
  it("lets the database apply ordinary record edits", async () => {
    h.rpc.mockResolvedValueOnce({ data: { ok: true, version: "2026-12-16T10:00:01.000+00:00" }, error: null });
    const r = await writeOwnerVault("owner", await encodeVault(delta), "delta");
    expect(r).toEqual({ ok: true, version: "2026-12-16T10:00:01.000+00:00" });
    expect(h.rpc).toHaveBeenCalledWith("mindprint_apply_vault_delta", expect.objectContaining({ p_id: "owner", p_delta: delta }));
    expect(h.chain.update).not.toHaveBeenCalled();
  });
  it("reports conflicts from the database and falls back when the function is missing", async () => {
    h.rpc.mockResolvedValueOnce({ data: { ok: false, reason: "conflict" }, error: null });
    expect(await writeOwnerVault("owner", await encodeVault(delta), "delta")).toEqual({ ok: false, reason: "conflict" });
    h.rpc.mockResolvedValueOnce({ data: null, error: { code: "PGRST202" } });
    await writeOwnerVault("owner", await encodeVault(delta), "delta");
    expect(h.chain.update).toHaveBeenCalled();
  });
  it("keeps server-merged lists on the in-app path", () => {
    expect(dbAppliesDelta(delta)).toBe(true);
    expect(dbAppliesDelta({ fields: [], lists: [{ key: "shares" }] })).toBe(false);
    expect(dbAppliesDelta({ fields: [{ key: "mindprints" }], lists: [] })).toBe(false);
    expect(dbAppliesDelta({ fields: [{ key: "settings" }], lists: [] })).toBe(true);
  });
});
