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


/** Send a bounded, text-only working window without changing the saved chat.
 * Keep the newest question verbatim so server-side input validation still applies.
 * Older provider reasoning and tool payloads are not needed for conversation.
 */
export function chatWorkingWindow(messages: UIMessage[]): UIMessage[] {
  const recent = messages.slice(-16);
  const selected: UIMessage[] = [];
  let remaining = 24_000;
  for (let i = recent.length - 1; i >= 0; i--) {
    const message = recent[i];
    if (message.role !== "user" && message.role !== "assistant") continue;
    const text = message.parts.filter(part => part.type === "text").map(part => part.text).join("");
    if (!text.trim()) continue;
    const latest = i === recent.length - 1;
    const limit = latest ? text.length : Math.min(remaining, 6000);
    if (limit <= 0) break;
    const excerpt = text.slice(0, limit);
    selected.unshift({ id: message.id, role: message.role, parts: [{ type: "text", text: excerpt }] });
    remaining -= excerpt.length;
  }
  return selected;
}
