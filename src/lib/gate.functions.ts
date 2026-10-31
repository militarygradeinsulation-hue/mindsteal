import { createServerFn } from "@tanstack/react-start";
import { useSession } from "@tanstack/react-start/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { gateSessionConfig, getGateUser, signGateToken, userCodes, type GateSession } from "./gate.server";

const matches = (input: string, expected: string) =>
  timingSafeEqual(createHash("sha256").update(input).digest(), createHash("sha256").update(expected).digest());

export const checkUnlocked = createServerFn({ method: "GET" }).handler(async () => {
  const user = await getGateUser();
  return { unlocked: user !== null, user };
});

export const unlockSite = createServerFn({ method: "POST" })
  .inputValidator((data: { code: string }) => ({ code: String(data?.code ?? "").slice(0, 32) }))
  .handler(async ({ data }) => {
    let user: string | null = null;
    const expected = process.env["SITE_PASSWORD"];
    if (expected && matches(data.code, expected)) user = "owner";
    else for (const [code, id] of Object.entries(userCodes())) if (matches(data.code, code)) user = id;
    if (!user) return { ok: false as const };
    const session = await useSession<GateSession>(gateSessionConfig());
    await session.clear();
    await session.update({ unlocked: true, user });
    return { ok: true as const, token: signGateToken(user) };
  });

export const lockSite = createServerFn({ method: "POST" }).handler(async () => {
  const session = await useSession<GateSession>(gateSessionConfig());
  await session.clear();
  return { ok: true as const };
});
