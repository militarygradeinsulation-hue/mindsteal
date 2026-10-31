import { createMiddleware } from "@tanstack/react-start";

export const GATE_TOKEN_KEY = "mp-gate-token";

export function readGateToken(): string | null {
  try { return typeof window === "undefined" ? null : window.localStorage.getItem(GATE_TOKEN_KEY); } catch { return null; }
}
export function writeGateToken(token: string | null) {
  try {
    if (token) window.localStorage.setItem(GATE_TOKEN_KEY, token);
    else window.localStorage.removeItem(GATE_TOKEN_KEY);
  } catch { /* storage unavailable */ }
}

// Sends the signed access token with every server call so sign-in survives
// browsers that drop the session cookie.
export const attachGateToken = createMiddleware({ type: "function" }).client(async ({ next }) => {
  const token = readGateToken();
  return next({ headers: token ? { "x-mp-gate": token } : {} });
});
