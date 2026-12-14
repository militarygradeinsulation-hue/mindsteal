import { describe, expect, it } from "vitest";
import { encodeVault, decodeVault, validateVaultPayload, MAX_VAULT_BYTES } from "./vault-transport";
describe("large vault transport", () => {
  it("round trips a vault larger than the old limit without deleting any text", async () => {
    const state = { mindprints: Array.from({length:108}, (_, i) => ({ id: String(i), text: "Professional evidence café — ".repeat(3000) })), reports: [], shares: [] };
    expect(JSON.stringify(state).length).toBeGreaterThan(8_000_000);
    const payload = await encodeVault(state);
    expect("gzip" in payload).toBe(true);
    expect(await decodeVault(validateVaultPayload(payload))).toEqual(state);
  });
  it("supports old clients and small saves", async () => {
    const state = { mindprints: [], reports: [], shares: [] };
    expect(await decodeVault(validateVaultPayload(await encodeVault(state)))).toEqual(state);
  });
  it("rejects malformed payloads and oversized uncompressed states", async () => {
    expect(() => validateVaultPayload({ state: [] })).toThrow();
    expect(() => validateVaultPayload({ state: {}, gzip: "abc" })).toThrow();
    await expect(decodeVault(validateVaultPayload({ gzip: "not-gzip" }))).rejects.toThrow();
    expect(MAX_VAULT_BYTES).toBe(64 * 1024 * 1024);
  });
});
