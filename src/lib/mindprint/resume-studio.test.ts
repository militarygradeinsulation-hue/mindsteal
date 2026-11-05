import { describe, expect, it } from "vitest";
import { addedNumberWarnings, mergeResumeStudio, sanitizeResumeStudio } from "./resume-studio";

const at = "2026-11-05T10:00:00.000Z";
const pair = (updatedAt = at, deletedAt?: string) => ({
  id: "rs_12345678", beforeName: "Original", afterName: "Edited", before: "Original experience", after: "Evidence-first rewrite", note: "", createdAt: at, updatedAt, ...(deletedAt ? { deletedAt } : {}),
});

describe("resume style studio account data", () => {
  it("rejects incomplete example pairs and sanitizes untrusted fields", () => {
    expect(sanitizeResumeStudio({ pairs: [{ ...pair(), before: "" }, pair()], drafts: [] }).pairs).toHaveLength(1);
    expect(sanitizeResumeStudio({ pairs: "not an array", drafts: null })).toEqual({ pairs: [], drafts: [] });
  });
  it("keeps the newest version and a deletion tombstone", () => {
    const old = pair();
    const removed = pair("2026-11-05T11:00:00.000Z", "2026-11-05T11:00:00.000Z");
    expect(mergeResumeStudio({ pairs: [old] }, { pairs: [removed] }).pairs[0].deletedAt).toBe(removed.deletedAt);
  });
  it("flags newly added metrics and dates but retains existing source numbers", () => {
    expect(addedNumberWarnings("Designed 200 assets in 2024.", "Designed 200 assets in 2024. Managed 30 clients.")).toEqual([
      "New number or date 30 is not visible in the source. Verify before using.",
    ]);
  });
});
