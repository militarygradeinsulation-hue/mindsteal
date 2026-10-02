import { useSession } from "@tanstack/react-start/server";

// `user` identifies whose vault this session owns; "owner" is Joseph (SITE_PASSWORD).
export type GateSession = { unlocked?: boolean; user?: string };

export const gateSessionConfig = () => ({
  password: process.env["SESSION_SECRET"]!,
  name: "mp-gate",
  maxAge: 60 * 60 * 24 * 30,
  cookie: { httpOnly: true, secure: true, sameSite: "lax" as const, path: "/" },
});

export async function getGateUser(): Promise<string | null> {
  const session = await useSession<GateSession>(gateSessionConfig());
  if (!session.data.unlocked) return null;
  return session.data.user ?? "owner";
}

export async function isSiteUnlocked(): Promise<boolean> {
  return (await getGateUser()) !== null;
}

export function userCodes(): Record<string, string> {
  try { return JSON.parse(process.env["USER_ACCESS_CODES"] ?? "{}"); } catch { return {}; }
}
