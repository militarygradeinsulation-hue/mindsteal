import { describe, expect, it } from "vitest";
import { appendPersonMemory, latestRecallQuestion, rankRecall, recallProfile, scopedMemories, type ProfileRecallIndex } from "./memory-recall";
import type { EvidenceRecord, PersonMemory } from "./types";
const memo = (id: string, ask: string, mindprintId = "profile-a", at = "2025-01-01", learned = "Prior answer"): PersonMemory => ({ id, mindprintId, at, ask, learned });
const rank = (entries: PersonMemory[], question: string) => rankRecall(entries, question, m => m.ask + " " + m.learned, m => m.at, 12);
describe("profile memory recall", () => {
  it("retrieves a relevant old note even behind hundreds of recent irrelevant ones", () => {
    const relevant = memo("old", "How did we verify the forecasting model?");
    const other = Array.from({length: 250}, (_, i) => memo(String(i), "Calendar appointment", "profile-a", "2026-01-01"));
    expect(rank([relevant, ...other], "forecasting model").map(x => x.record.id)).toEqual(["old"]);
  });
  it("keeps memory scoped to the selected profile and deduplicates exact chat repeats", () => {
    const a = memo("a", "Delivery plan");
    const b = memo("b", "Delivery plan", "profile-b");
    expect(scopedMemories([a, b, {...a, id: "repeat"}], "profile-a").map(x => x.id)).toEqual(["repeat"]);
    expect(appendPersonMemory([a, b], {...a, id: "repeat"})).toEqual([a, b]);
  });
  it("returns no unrelated memory; recognizes explicit topic aliases", () => {
    expect(rank([memo("1", "How does management work?")], "leadership")[0]?.terms).toEqual(["leadership"]);
    expect(rank([memo("1", "How does management work?")], "payroll")).toEqual([]);
  });
  it("ranks most recent on empty browse and does not count substring matches", () => {
    const words = [memo("old", "Risk report"), memo("new", "Task", "profile-a", "2026-01-01")];
    expect(rank(words, "").map(x => x.record.id)).toEqual(["new", "old"]);
    expect(rank([memo("1", "Task")], "ask")).toEqual([]);
  });
  it("keeps source records and conversation notes separate", () => {
    const ev = {id:"e",rawExcerpt:"We plan delivery around the stated schedule",sourceName:"Interview",category:"execution",normalizedSignal:"delivery",date:"2025-01-01"} as EvidenceRecord;
    const index: ProfileRecallIndex = { evidence:[ev], notes:[memo("m","delivery")], sources:1, attributed:()=>true };
    const result = recallProfile(index, "delivery");
    expect(result.evidence[0]?.record.id).toBe("e");
    expect(result.notes[0]?.record.id).toBe("m");
  });
  it("uses the latest user question, not assistant or tool text", () => {
    expect(latestRecallQuestion([{role:"user",parts:[{type:"text",text:"relevant query"},{type:"tool",text:"ignore"}]},{role:"assistant",parts:[{type:"text",text:"answer"}]}])).toBe("relevant query");
  });
});
