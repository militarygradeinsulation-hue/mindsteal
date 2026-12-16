import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SEED_STATE } from "./seed";
import type { CompanyWorkspace } from "./types";

const vault = vi.hoisted(() => ({ loadVault: vi.fn(), saveVault: vi.fn().mockResolvedValue({ok:true}), saveIndividualMindprint: vi.fn() }));
vi.mock("./vault.functions", () => vault);
vi.mock("./vault-sync-client", async () => {
  const {encodeVault}=await import("./vault-transport");
  class VaultConnectionError extends Error {constructor(readonly reason:string){super(reason);}}
  return {readCloudVault:vault.loadVault, VaultConnectionError,
    writeCloudVault:async (input:{owner:string;snapshot:object;baseline?:object;version?:string|null})=>vault.saveVault({data:{...await encodeVault(input.snapshot),owner:input.owner}})};
});
vi.mock("sonner", () => ({ toast: { error: vi.fn(), dismiss: vi.fn(), warning: vi.fn(), success: vi.fn() } }));
const at = "2026-10-29T10:00:00Z";
const workspace = (id: string, deletedAt?: string): CompanyWorkspace => ({ id, name: id, members: [], actions: [], createdAt: at, updatedAt: deletedAt ?? at, deletedAt });

describe("browser store persistence wiring", () => {
  const storage = new Map<string, string>();
  beforeEach(() => {
    vi.resetModules(); vi.useFakeTimers(); storage.clear(); vault.loadVault.mockReset(); vault.saveVault.mockReset().mockResolvedValue({ok:true}); vault.saveIndividualMindprint.mockReset();
    vi.stubGlobal("window", {});
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
  });
  afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals(); });

  it("hydrateStore migrates missing company fields before a cloud response", async () => {
    storage.set("mindprint.state.v1", JSON.stringify({ notes: [{ id: "note", mindprintId: "person", text: "Keep" }] }));
    vault.loadVault.mockReturnValue(new Promise(() => {}));
    const store = await import("./store");
    store.hydrateStore();
    expect(store.getState().companyWorkspaces).toEqual([]);
    expect(store.getState().memories).toEqual([]);
    expect(store.getState().notes[0].id).toBe("note");
  });

  it("cloud merge retains independent workspaces and tombstones and saves them back", async () => {
    storage.set("mindprint.user", "owner");
    storage.set("mindprint.state.v1", JSON.stringify({ ...SEED_STATE, companyWorkspaces: [workspace("local"), workspace("deleted", "2026-10-29T11:00:00Z")] }));
    vault.loadVault.mockResolvedValue({ user: "owner", json: JSON.stringify({ ...SEED_STATE, companyWorkspaces: [workspace("remote"), workspace("deleted")] }) });
    const store = await import("./store"); store.hydrateStore();
    await vi.advanceTimersByTimeAsync(1300);
    expect(store.getState().companyWorkspaces.map(w => w.id).sort()).toEqual(["deleted", "local", "remote"]);
    expect(store.getState().companyWorkspaces.find(w => w.id === "deleted")?.deletedAt).toBe("2026-10-29T11:00:00Z");
    expect(vault.saveVault).toHaveBeenCalledWith({ data: { state: store.getState(), owner: "owner" } });
  });

  it("requires an individual cloud acknowledgement even when the full workspace save fails", async () => {
    const profile = { id: "test-scan", demo: false, subject: { name: "Test Scan" }, sources: [], evidence: [] } as unknown as typeof SEED_STATE.mindprints[number];
    vault.loadVault.mockResolvedValue({ user: "owner", json: JSON.stringify(SEED_STATE) });
    const store = await import("./store"); store.hydrateStore();
    await vi.advanceTimersByTimeAsync(1300);
    store.setState(s => ({ ...s, mindprints: [profile, ...s.mindprints] }));
    vault.saveIndividualMindprint.mockRejectedValueOnce(new Error("offline"));
    await expect(store.confirmMindprintSave(profile.id)).rejects.toThrow("offline");
    expect(store.getState().mindprints.find(p => p.id === profile.id)).toEqual(profile);
    vault.saveIndividualMindprint.mockResolvedValueOnce({ok:true,id:profile.id});
    await expect(store.confirmMindprintSave(profile.id)).resolves.toBeUndefined();
    expect(vault.saveIndividualMindprint).toHaveBeenLastCalledWith({ data: { owner:"owner",profile } });
  });

  it("retries an interrupted cloud save and uploads the retained edits", async () => {
    vault.loadVault.mockResolvedValue({ user: "owner", json: JSON.stringify(SEED_STATE) });
    const store = await import("./store");
    store.hydrateStore();
    await vi.advanceTimersByTimeAsync(1300);
    vault.saveVault.mockClear().mockRejectedValueOnce(new Error("network interrupted"));
    store.setState(s => ({ ...s, folders: [...s.folders, "Retained edit"] }));
    await vi.advanceTimersByTimeAsync(1300);
    expect(vault.saveVault).toHaveBeenCalledTimes(1);
    expect(store.getState().folders).toContain("Retained edit");
    await vi.advanceTimersByTimeAsync(2600);
    expect(vault.saveVault).toHaveBeenCalledTimes(2);
    expect(vault.saveVault).toHaveBeenLastCalledWith({ data: { state: store.getState(), owner: "owner" } });
  });

  it("does not repeatedly upload with an expired access-code session", async () => {
    vault.loadVault.mockResolvedValue({ user: "owner", json: JSON.stringify(SEED_STATE) });
    const store = await import("./store");
    store.hydrateStore();
    await vi.advanceTimersByTimeAsync(1300);
    vault.saveVault.mockClear().mockResolvedValueOnce({ok:false, reason:"session"});
    store.setState(s => ({ ...s, folders: [...s.folders, "Pending"] }));
    await vi.advanceTimersByTimeAsync(60000);
    expect(vault.saveVault).toHaveBeenCalledTimes(1);
    expect(store.getState().folders).toContain("Pending");
  });

  it("explicit report flush requires the confirmed owner and uses the same upload path", async () => {
    vault.loadVault.mockResolvedValue({ user: "owner", json: JSON.stringify(SEED_STATE) });
    const store = await import("./store");
    await expect(store.flushCloudSave()).rejects.toThrow("session");
    expect(vault.saveVault).not.toHaveBeenCalled();
    store.hydrateStore();
    await vi.advanceTimersByTimeAsync(1300);
    store.setState(s => ({ ...s, folders: [...s.folders, "Report update"] }));
    await store.flushCloudSave();
    expect(vault.saveVault).toHaveBeenLastCalledWith({ data: { state: store.getState(), owner: "owner" } });
  });

  it("does not upload an already-confirmed unchanged cloud vault on page load", async () => {
    const {hydrateSavedState}=await import("./state-persistence");
    const saved=hydrateSavedState(SEED_STATE);
    storage.set("mindprint.user","owner");
    storage.set("mindprint.state.v1",JSON.stringify(saved));
    vault.loadVault.mockResolvedValue({user:"owner",json:JSON.stringify(saved),version:"2026-12-15T21:00:00Z"});
    const store=await import("./store");store.hydrateStore();
    await vi.advanceTimersByTimeAsync(1500);
    expect(vault.saveVault).not.toHaveBeenCalled();
    store.setState(s=>({...s,folders:[...s.folders,"New edit"]}));
    await vi.advanceTimersByTimeAsync(1300);
    expect(vault.saveVault).toHaveBeenCalledTimes(1);
  });

  it("a different vault owner never receives the previous owner's local workspace", async () => {
    storage.set("mindprint.user", "previous");
    storage.set("mindprint.state.v1", JSON.stringify({ ...SEED_STATE, companyWorkspaces: [workspace("private")] }));
    vault.loadVault.mockResolvedValue({ user: "current", json: JSON.stringify({ ...SEED_STATE, companyWorkspaces: [workspace("current")] }) });
    const store = await import("./store"); store.hydrateStore();
    await vi.advanceTimersByTimeAsync(1300);
    expect(store.getState().companyWorkspaces.map(w => w.id)).toEqual(["current"]);
    expect(JSON.parse(storage.get("mindprint.state.v1") ?? "{}").companyWorkspaces.map((w: CompanyWorkspace) => w.id)).toEqual(["current"]);
  });
});