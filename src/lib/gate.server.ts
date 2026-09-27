import { useSession } from "@tanstack/react-start/server";

export type GateSession = { unlocked?: boolean };

export const gateSessionConfig = () => ({
  password: process.env["SESSION_SECRET"]!,
  name: "mp-gate",
  maxAge: 60 * 60 * 24 * 30,
  cookie: { httpOnly: true, secure: true, sameSite: "lax" as const, path: "/" },
});

export async function isSiteUnlocked(): Promise<boolean> {
  const session = await useSession<GateSession>(gateSessionConfig());
  return !!session.data.unlocked;
}