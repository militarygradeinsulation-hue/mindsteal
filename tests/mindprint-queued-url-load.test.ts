import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { linkedInProfileSlug } from "../src/lib/mindprint/public-source-discovery";

const scan = readFileSync(new URL("../src/routes/_app.scan.tsx", import.meta.url), "utf8");

describe("Mindprint LinkedIn URL Load recovery", () => {
  it("accepts pasted LinkedIn profile URLs and rejects non-profile pages", () => {
    expect(linkedInProfileSlug("https://www.linkedin.com/in/amy-jones-12345/?trk=public_profile")).toBe("amy-jones-12345");
    expect(linkedInProfileSlug("linkedin.com/in/joseph-toney")).toBe("joseph-toney");
    expect(linkedInProfileSlug("https://www.linkedin.com/company/example")).toBeNull();
  });

  it("does not remove a queued entry before research actually succeeds", () => {
    const load = scan.slice(scan.indexOf("async function loadQueuedEntry"), scan.indexOf("function queueUrlForLater"));
    expect(load).toContain("await runAutofill(canonical");
    expect(load).not.toContain("queue.filter");
    const finish = scan.slice(scan.indexOf("async function finishSavedScan()"), scan.indexOf("async function run()"));
    expect(finish).toContain("await confirmMindprintSave(pending.id)");
    expect(finish).toContain("queue: state.queue.filter(item => linkedInProfileSlug(item.input) !== pending.slug)");
    expect(finish.indexOf("await confirmMindprintSave(pending.id)")).toBeLessThan(finish.indexOf("queue: state.queue.filter"));
  });

  it("allows saving a URL without expensive research, and does not create unsupported evidence", () => {
    const save = scan.slice(scan.indexOf("function queueUrlForLater"), scan.indexOf("const dup = duplicateOf"));
    expect(save).toContain('status: "awaiting_content"');
    expect(save).not.toContain("runAutofill(");
    expect(scan).toContain("Save URL for later (no research credits)");
    expect(scan).toContain("No attributable text available");
  });

  it("does not mix the previous person's data with the next profile and surfaces errors", () => {
    expect(scan).toContain("lastResearchSlug.current");
    expect(scan).toContain("setProfileDraft({ text: \"\", auto: false })");
    expect(scan).toContain("setExpansions([])");
    expect(scan).toContain("inFlightResearch.current = true");
    expect(scan).toContain("inFlightResearch.current = false");
    expect(scan).toContain('setResearchLoadError(message)');
    expect(scan).toContain('role="alert"');
    expect(scan).toContain("LinkedIn URL saved to the queue.");
  });
});
