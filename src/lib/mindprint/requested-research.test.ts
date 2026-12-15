import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-start", () => ({
  createServerOnlyFn: (fn: unknown) => fn,
  createServerFn: () => ({ inputValidator: (validate: (data: unknown) => unknown) => ({
    handler: (handler: (args: { data: unknown }) => unknown) =>
      async (args: { data: unknown }) => handler({ data: validate(args.data) }),
  }) }),
}));
vi.mock("../gate.server", () => ({ getGateUser: async () => "owner" }));
vi.mock("./public-research-provider.server", () => ({
  createPublicResearchProviderState: () => ({ diagnostics: [] }),
  searchPublicResearch: async () => [{ url: "https://example.org/pricing", title: "Example Company pricing", description: "Example Company publishes pricing." }],
}));

import { researchRequestedPublicTopic } from "./autofill.functions";
import { optionalRequestedResearch } from "./requested-research";

afterEach(() => vi.clearAllMocks());
describe("requested public research validation", () => {
  it.each(["pricing", "funding", "hiring"])("accepts the short topic %s", async request => {
    const result = await researchRequestedPublicTopic({ data: { company: "Example Company", request } });
    expect(result.ok).toBe(true);
    expect(result.findings[0]?.url).toBe("https://example.org/pricing");
  });
  it("isolates a topic provider rejection from the main update", async () => {
    const result = await optionalRequestedResearch({ company: "Example Company", request: "pricing" }, async () => { throw new Error("offline"); });
    expect(result).toMatchObject({ ok: false, findings: [] });
  });
  it("isolates an overlength company without making a topic request", async () => {
    const research = vi.fn();
    const result = await optionalRequestedResearch({ company: "x".repeat(121), request: "hiring" }, research);
    expect(result?.ok).toBe(false);
    expect(research).not.toHaveBeenCalled();
  });
});