// Lossless vault transport. Keep the persisted database format unchanged.
export const MAX_VAULT_BYTES = 64 * 1024 * 1024;
export const MAX_VAULT_WIRE_CHARS = 32 * 1024 * 1024;
export const VAULT_COMPRESS_THRESHOLD = 512 * 1024;
export type VaultPayload = ({ state: object; gzip?: never } | { gzip: string; state?: never }) & { owner?: string };

async function collect(stream: ReadableStream<Uint8Array>, max: number): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > max) { await reader.cancel(); throw new Error("Vault exceeds the current storage limit."); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const result = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.length; }
  return result;
}
function base64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 16384) binary += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(binary);
}
export async function encodeVault(state: object): Promise<VaultPayload> {
  const bytes = new TextEncoder().encode(JSON.stringify(state));
  if (bytes.length > MAX_VAULT_BYTES) throw new Error("Vault exceeds the current storage limit.");
  if (bytes.length < VAULT_COMPRESS_THRESHOLD || typeof CompressionStream === "undefined") return { state };
  const compressed = await collect(new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip")), MAX_VAULT_BYTES);
  const gzip = base64(compressed);
  if (gzip.length > MAX_VAULT_WIRE_CHARS || gzip.length >= bytes.length) return { state };
  return { gzip };
}
export function validateVaultPayload(data: unknown): VaultPayload {
  if (!data || typeof data !== "object") throw new Error("Invalid vault payload.");
  const x = data as { state?: object; gzip?: string; owner?: string };
  if (x.owner !== undefined && (typeof x.owner !== "string" || !x.owner || x.owner.length > 120)) throw new Error("Invalid vault owner.");
  const owner = x.owner === undefined ? {} : { owner: x.owner };
  if (typeof x.gzip === "string" && !x.state && x.gzip.length > 0 && x.gzip.length <= MAX_VAULT_WIRE_CHARS) return { gzip: x.gzip, ...owner };
  if (x.state && typeof x.state === "object" && !Array.isArray(x.state) && !x.gzip &&
      new TextEncoder().encode(JSON.stringify(x.state)).length <= MAX_VAULT_BYTES) return { state: x.state, ...owner };
  throw new Error("Invalid vault payload or storage limit exceeded.");
}
export async function decodeVault(data: VaultPayload): Promise<object> {
  if ("state" in data && data.state) return data.state;
  if (!data.gzip || data.gzip.length > MAX_VAULT_WIRE_CHARS) throw new Error("Invalid compressed vault.");
  const bytes = Uint8Array.from(atob(data.gzip), c => c.charCodeAt(0));
  const raw = await collect(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")), MAX_VAULT_BYTES);
  const state: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw));
  if (!state || typeof state !== "object" || Array.isArray(state)) throw new Error("Invalid vault state.");
  return state;
}
