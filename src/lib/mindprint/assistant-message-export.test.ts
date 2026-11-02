import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  assistantMessageText, assistantPdfBytes, exportFileName,
} from "./assistant-message-export";

describe("per-assistant-response exports", () => {
  it("preserves Unicode in plain text and strips non-text message parts", () => {
    expect(assistantMessageText([{ type: "text", text: "Résumé\nNext action →" }, { type: "tool", text: "hidden" }]))
      .toBe("Résumé\nNext action →");
  });
  it("makes safe unique filenames for every reply", () => {
    expect(exportFileName("Mindprint / Council", "msg_ABC-123", "txt"))
      .toBe("mindprint-Mindprint-Council-msg_ABC-123.txt");
    expect(exportFileName("../../Client Name", "another-id", "pdf")).not.toContain("../");
  });
  it("produces a valid PDF with cross-reference offsets and more than one page", () => {
    const bytes = assistantPdfBytes("A long council response.\n".repeat(140), "Business Council");
    const text = new TextDecoder().decode(bytes);
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text).toContain("/Count 3");
    expect(text).toContain("xref\n");
    expect(text).toContain("%%EOF");
    const match = text.match(/startxref\n(\d+)\n/);
    expect(match).not.toBeNull();
    expect(text.slice(Number(match![1]), Number(match![1]) + 4)).toBe("xref");
  });
  it("escapes literal PDF syntax and converts smart punctuation", () => {
    const text = new TextDecoder().decode(assistantPdfBytes("Example (one) \\ — “two”", "Test"));
    expect(text).toContain("Example \\(one\\)");
    expect(text).toContain("two");
    expect(text).toContain("endstream");
  });
  it("offers actions beneath both types of bot replies, never user replies", () => {
    for (const name of ["person-assistant.tsx", "report-assistant.tsx"]) {
      const source = readFileSync(new URL("../../components/mp/" + name, import.meta.url), "utf8");
      expect(source).toContain('message.role === "assistant" && <AssistantMessageActions');
      expect(source).toContain("messageId={message.id}");
    }
    const component = readFileSync(new URL("../../components/mp/assistant-message-actions.tsx", import.meta.url), "utf8");
    expect(component).toContain("Copy this response");
    expect(component).toContain("Download this response as TXT");
    expect(component).toContain("Download this response as PDF");
  });
});
