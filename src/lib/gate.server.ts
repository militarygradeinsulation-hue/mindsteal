import { useSession, getRequestHeader } from "@tanstack/react-start/server";
import { createHmac, timingSafeEqual } from "node:crypto";

// `user` identifies whose vault this session owns; "owner" is Joseph (SITE_PASSWORD).
export type GateSession = { unlocked?: boolean; user?: string };

const MAX_AGE = 60 * 60 * 24 * 30;

export const gateSessionConfig = () => ({
  password: process.env["SESSION_SECRET"]!,
  name: "mp-gate",
  maxAge: MAX_AGE,
  cookie: { httpOnly: true, secure: true, sameSite: "lax" as const, path: "/" },
});

// Signed fallback token for browsers that block the session cookie
// (embedded previews, iPhone Safari). Sent as the x-mp-gate header.
const sign = (payload: string) =>
  createHmac("sha256", process.env["SESSION_SECRET"]!).update(`mp-gate:${payload}`).digest("base64url");

export function signGateToken(user: string): string {
  const payload = Buffer.from(JSON.stringify({ u: user, e: Date.now() + MAX_AGE * 1000 })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function verifyGateToken(token: string | undefined | null): string | null {
  if (!token || token.length > 1024) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const a = Buffer.from(sig);
  const b = Buffer.from(sign(payload));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const { u, e } = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof u !== "string" || !u || typeof e !== "number" || e < Date.now()) return null;
    return u;
  } catch {
    return null;
  }
}

export async function getGateUser(): Promise<string | null> {
  const session = await useSession<GateSession>(gateSessionConfig());
  if (session.data.unlocked) return session.data.user ?? "owner";
  return verifyGateToken(getRequestHeader("x-mp-gate"));
}

export async function isSiteUnlocked(): Promise<boolean> {
  return (await getGateUser()) !== null;
}

export function userCodes(): Record<string, string> {
  try { return JSON.parse(process.env["USER_ACCESS_CODES"] ?? "{}"); } catch { return {}; }
}
