import type { Mindprint } from "./types";

/** A conversation container, NOT a scanned person. Never insert it in the Mindprint library. */
export function createCouncilWorkspace(id: string): Mindprint {
  if (!/^council_[a-z0-9-]{8,90}$/i.test(id)) throw new Error("Invalid council conversation ID.");
  return {
    id,
    subject: { name: "Your business idea", headline: "User-directed brainstorming, not a person scan", role: "", company: "" },
    goal: "Understand", depth: "Quick Scan", sources: [], evidence: [],
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    demo: false, favorite: false, pinned: false, tags: [],
    stakeholderRole: "Unassigned", snapshots: [], crmStatus: "not_synced",
  };
}
