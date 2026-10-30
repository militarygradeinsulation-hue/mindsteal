import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readLocalConversation, sanitizeChatMessages, saveLocalConversation } from "../src/lib/mindprint/chat-storage";

const read = (path: string) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("all external-store reads share a stable snapshot regardless of selector allocation", () => {
  const store = read("src/lib/mindprint/store.ts");
  assert.match(store, /const readClientSnapshot = \(\) => state/);
  assert.match(store, /const readServerSnapshot = \(\) => SEED_STATE/);
  assert.match(store, /useSyncExternalStore\(subscribeToStore, readClientSnapshot, readServerSnapshot\)/);
  assert.doesNotMatch(store, /\(\) => sel\(state\)/);
  const assistant = read("src/components/mp/person-assistant.tsx");
  assert.match(assistant, /const allMemories = useStore\(\(st\) => st\.memories\)/);
  assert.match(assistant, /useMemo\(\(\) => \(allMemories \?\? \[\]\)\.filter/);
  assert.match(assistant, /<AssistantErrorBoundary/);
});

test("old, malformed or unexpected chat messages cannot crash reopening", () => {
  const raw = [
    null, 13, {}, { id: 13, role: "user", parts: [{ type: "text", text: "No" }] },
    { id: "good", role: "user", parts: [{ type: "text", text: "Hello" }, { type: "reasoning", text: "Private reasoning" }] },
    { id: "corrupt", role: "assistant", parts: [{ type: "text" }] },
  ];
  const messages = sanitizeChatMessages(raw);
  assert.equal(messages.length, 1);
  assert.equal(messages[0]?.id, "good");
  assert.deepEqual(messages[0]?.parts, [{ type: "text", text: "Hello" }]);
  assert.equal(JSON.stringify(messages).includes("Private reasoning"), false);
  const many = Array.from({ length: 120 }, (_, i) => ({ id: String(i), role: "user", parts: [{ type: "text", text: "A".repeat(12000) }] }));
  const bounded = sanitizeChatMessages(many);
  assert.equal(bounded.length, 60);
  assert.equal(bounded[0]?.id, "60");
  assert.equal(bounded[0]?.parts[0]?.type, "text");
  assert.equal((bounded[0]?.parts[0] as { text: string }).text.length, 9000);
});

test("iOS browser storage rejection never escapes the Ask Mindprint panel", () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  try {
    Object.defineProperty(globalThis, "window", {
      configurable: true, value: {
        get localStorage() { throw new Error("SecurityError: blocked in private browsing"); },
      },
    });
    assert.deepEqual(readLocalConversation("id"), []);
    assert.equal(saveLocalConversation("id", []), false);
    Object.defineProperty(globalThis, "window", {
      configurable: true, value: {
        localStorage: {
          getItem: () => "invalid-json",
          setItem: () => { throw new Error("QuotaExceededError"); },
        },
      },
    });
    assert.deepEqual(readLocalConversation("id"), []);
    assert.equal(saveLocalConversation("id", []), false);
  } finally {
    if (previous) Object.defineProperty(globalThis, "window", previous);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

test("local conversation reads and writes remain available when storage works", () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  const items = new Map<string, string>();
  try {
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: { localStorage: {
        getItem: (key: string) => items.get(key) ?? null,
        setItem: (key: string, val: string) => { items.set(key, val); },
      } },
    });
    const chat = sanitizeChatMessages([{ id: "hello", role: "user", parts: [{ type: "text", text: "Hello from phone" }] }]);
    assert.equal(saveLocalConversation("profile-1", chat), true);
    assert.deepEqual(readLocalConversation("profile-1"), chat);
    assert.deepEqual(readLocalConversation("profile-2"), []);
  } finally {
    if (previous) Object.defineProperty(globalThis, "window", previous);
    else Reflect.deleteProperty(globalThis, "window");
  }
});
