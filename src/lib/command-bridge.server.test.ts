import { afterEach, describe, expect, it, vi } from "vitest";
import { sendPurchaseToCommand } from "./command-bridge.server";

const order = { orderId: "00000000-0000-4000-8000-000000000001", email: "pat@example.com", tier: "Full" };
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("Command purchase event", () => {
  it("sends nothing without a secret", async () => {
    vi.stubEnv("COMMAND_INTAKE_SECRET", "");
    const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
    expect(await sendPurchaseToCommand(order)).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("sends buyer contact only", async () => {
    vi.stubEnv("COMMAND_INTAKE_SECRET", "s".repeat(40));
    const fetcher = vi.fn().mockResolvedValue(Response.json({ received: true })); vi.stubGlobal("fetch", fetcher);
    expect(await sendPurchaseToCommand(order)).toBe(true);
    const init = fetcher.mock.calls[0]![1];
    expect(Object.keys(JSON.parse(init.body)).sort()).toEqual(["email", "key", "kind", "source", "summary", "title"]);
    expect(init.headers["x-aetheris-signature"]).toMatch(/^[a-f0-9]{64}$/);
  });
  it("never breaks delivery when Command is down", async () => {
    vi.stubEnv("COMMAND_INTAKE_SECRET", "s".repeat(40));
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("down")));
    expect(await sendPurchaseToCommand(order)).toBe(false);
  });
});
