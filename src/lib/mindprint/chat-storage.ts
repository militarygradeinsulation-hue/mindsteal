import type { UIMessage } from "ai";

const localConversationKey = (id: string) => `mindprint:assistant:${id}`;
const MAX_MESSAGES = 60;
const MAX_TEXT_LENGTH = 9000;

/**
 * Do not read/write browser storage at module load or during server rendering.
 * Mobile browsers can refuse storage or hit quota when the Mindprint vault is large.
 */
function browserStorage(): Pick<Storage, "getItem" | "setItem"> | null {
  try { return typeof window === "undefined" ? null : window.localStorage; }
  catch { return null; }
}

export function sanitizeChatMessages(value: unknown): UIMessage[] {
  if (!Array.isArray(value)) return [];
  const clean: UIMessage[] = [];
  for (const message of value.slice(-MAX_MESSAGES)) {
    if (!message || typeof message !== "object" || typeof message.id !== "string" ||
      (message.role !== "assistant" && message.role !== "user") || !Array.isArray(message.parts)) continue;
    // Only retain displayable user/assistant text. Ignore invalid tool or reasoning
    // payloads from older SDK versions rather than crash the chat on reopening.
    const parts = message.parts.filter((part: unknown): part is { type: "text"; text: string } =>
      !!part && typeof part === "object" && "type" in part && part.type === "text" &&
      "text" in part && typeof part.text === "string"
    ).map((part: { type: "text"; text: string }) => ({ type: "text" as const, text: part.text.slice(0, MAX_TEXT_LENGTH) }));
    if (!parts.length) continue;
    clean.push({ id: message.id.slice(0, 120), role: message.role, parts });
  }
  return clean;
}

export function readLocalConversation(id: string): UIMessage[] {
  try {
    const storage = browserStorage();
    if (!storage) return [];
    return sanitizeChatMessages(JSON.parse(storage.getItem(localConversationKey(id)) ?? "[]"));
  } catch { return []; }
}

/** Failure is nonfatal; the chat stays usable even on full/blocked iOS storage. */
export function saveLocalConversation(id: string, messages: UIMessage[]): boolean {
  try {
    const storage = browserStorage();
    if (!storage) return false;
    storage.setItem(localConversationKey(id), JSON.stringify(sanitizeChatMessages(messages)));
    return true;
  } catch { return false; }
}
