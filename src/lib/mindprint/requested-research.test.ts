import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({ validator: (validate: (data: unknown) => unknown) => ({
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

afterEach(() => vi.clearAllMocks());
describe("requested public research validation", () => {
  it.each(["pricing", "funding", "hiring"])("accepts the short topic %s", async request => {
    const result = await researchRequestedPublicTopic({ data: { company: "Example Company", request } });
    expect(result.ok).toBe(true);
    expect(result.findings[0]?.url).toBe("https://example.org/pricing");
  });
});