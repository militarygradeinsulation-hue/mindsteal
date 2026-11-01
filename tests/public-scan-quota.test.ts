import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { quotaDecision, quotaMessage, quotaRetrySeconds } from "../src/lib/mindprint/public-scan-quota";

describe("Mindprint public scan quota messaging", () => {
  it("does not say a LinkedIn profile reached its limit when only the visitor has", () => {
    const decision = quotaDecision("public_lookup",3,1);
    expect(decision).toEqual({allowed:false,reason:"visitor",limit:3});
    const text = quotaMessage("public_lookup","visitor",3600);
    expect(text).toMatch(/This connection has reached/);
    expect(text).not.toMatch(/this profile has reached|free scans for this profile/i);
    expect(text).toMatch(/separate text allowance/);
  });
  it("identifies an actual profile-specific limit", () => {
    expect(quotaDecision("public_lookup",1,3)).toEqual({allowed:false,reason:"profile",limit:3});
    expect(quotaMessage("public_lookup","profile",65)).toMatch(/This profile or text/);
  });
  it("keeps user-provided text and public lookup quotas separate", () => {
    expect(quotaDecision("provided_text",3,3).allowed).toBe(true);
    expect(quotaDecision("provided_text",10,0).reason).toBe("visitor");
    expect(quotaDecision("public_lookup",2,2).allowed).toBe(true);
  });
  it("returns a rolling, bounded retry interval, not a misleading tomorrow claim", () => {
    const now=Date.parse("2026-11-01T12:00:00Z");
    expect(quotaRetrySeconds("2026-10-31T13:00:00Z",now)).toBe(3600);
    expect(quotaRetrySeconds("2026-11-01T11:59:00Z",now)).toBe(86340);
    expect(quotaRetrySeconds("2026-10-30T11:00:00Z",now)).toBe(1);
    expect(quotaRetrySeconds(undefined,now)).toBe(86400);
  });
  it("exposes the paste-based fallback and preserves existing previews on failure", () => {
    const ui=readFileSync(resolve(import.meta.dirname,"../src/components/mp/public-mindprint-embed.tsx"),"utf8");
    const server=readFileSync(resolve(import.meta.dirname,"../src/lib/mindprint/public-funnel.server.ts"),"utf8");
    expect(ui).toContain("Paste authorized professional writing instead");
    expect(ui).toContain("setPublicQuotaReached(true)");
    const scanBody = ui.split("async function scan(")[1]?.split("\n  return (")[0] ?? "";
    expect(scanBody).not.toContain("setPreview(null); setMap(null)");
    expect(ui).toContain("New Mindprint");
    expect(server).toContain('"Retry-After"');
    expect(server).toContain("canUseTextInstead");
    expect(server).not.toContain("Free scans for this profile have reached today's limit");
  });
});
