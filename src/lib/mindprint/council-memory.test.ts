import { describe, expect, it } from "vitest";
import { addCouncilMemory, captureCouncilMemory, sanitizeCouncilMemories, selectCouncilMemories } from "./council-memory";

const note = (text: string, id = text) => ({
  id, kind: "goal" as const, text, origin: "user" as const,
  createdAt: "2026-11-02T00:00:00Z", updatedAt: "2026-11-02T00:00:00Z",
});

describe("Council memory", () => {
  it("captures user statements without inserting model conclusions", () => {
    const memory = captureCouncilMemory("We will test our marketing plan", "A generated answer", "2026-11-02T00:00:00Z");
    expect(memory?.kind).toBe("decision");
    expect(memory?.text).toBe("We will test our marketing plan");
    expect(JSON.stringify(memory)).not.toContain("generated answer");
  });
  it("deduplicates and limits stored notes", () => {
    const first = note("Improve onboarding");
    expect(addCouncilMemory([first], { ...first, id: "updated" })).toHaveLength(1);
    expect(sanitizeCouncilMemories(Array.from({ length: 160 }, (_, i) => note("Goal " + i, String(i))))).toHaveLength(120);
  });
  it("selects relevant memories and excludes deleted items", () => {
    const items = [note("Marketing growth plan"), { ...note("Old marketing plan"), deletedAt: "2026-11-02" }, note("Warehouse logistics")];
    const relevant = selectCouncilMemories(items, "marketing", 2);
    expect(relevant[0].text).toBe("Marketing growth plan");
    expect(relevant.some(item => !!item.deletedAt)).toBe(false);
  });
});
