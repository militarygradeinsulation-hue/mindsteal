/** Quotas protect paid public lookups; text-only preview uses its own allowance.
 * The visitor and the profile are different dimensions: never report a
 * "profile limit" when only the shared visitor quota was exceeded.
 */
export type ScanMode = "public_lookup" | "provided_text";
export type QuotaReason = "visitor" | "profile";
export interface QuotaDecision {
  allowed: boolean;
  reason?: QuotaReason;
  limit: number;
}
export function quotaDecision(
  mode: ScanMode,
  clientCount: number,
  profileCount: number,
): QuotaDecision {
  const limit = mode === "public_lookup" ? 3 : 10;
  if (clientCount >= limit) return { allowed: false, reason: "visitor", limit };
  if (profileCount >= limit) return { allowed: false, reason: "profile", limit };
  return { allowed: true, limit };
}

export function quotaMessage(mode: ScanMode, reason: QuotaReason, retryAfterSeconds: number): string {
  const label = mode === "public_lookup" ? "public LinkedIn lookups" : "pasted-text previews";
  const period = retryAfterSeconds >= 3600
    ? Math.ceil(retryAfterSeconds / 3600) + " hour(s)"
    : Math.max(1, Math.ceil(retryAfterSeconds / 60)) + " minute(s)";
  const subject = reason === "visitor"
    ? "This connection has reached its free allowance for " + label + "."
    : "This profile or text has reached its free allowance for " + label + ".";
  return subject + " You can retry in about " + period + "." +
    (mode === "public_lookup"
      ? " If you have permission, paste professional writing to create a preview using the separate text allowance."
      : " Your text can be edited and retried after the allowance resets.");
}

export function quotaRetrySeconds(oldestCreatedAt: string | undefined, nowMs: number): number {
  if (!oldestCreatedAt) return 24 * 3600;
  const time = Date.parse(oldestCreatedAt);
  return Number.isFinite(time)
    ? Math.min(24 * 3600, Math.max(1, Math.ceil((time + 24 * 3600 * 1000 - nowMs) / 1000)))
    : 24 * 3600;
}
