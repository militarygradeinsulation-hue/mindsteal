/**
 * Aetheris Security Intelligence — safe shared foundation.
 * No network requests, credential collection, or active testing.
 * Only explicitly authorized assets can be submitted for active assessment.
 */
export type AssessmentMode = "public-footprint" | "authorized-passive" | "authorized-active";
export type FindingStatus = "candidate" | "verified" | "false-positive" | "remediated";
export type Severity = "informational" | "low" | "medium" | "high" | "critical";

export interface AssessmentScope {
  organizationId: string;
  assetId: string;
  hostname: string;
  mode: AssessmentMode;
  approvedHostnames: string[];
  authorizationId?: string;
  authorizationExpiresAt?: string;
  approvedBy?: string;
}

export interface SecurityFinding {
  id: string;
  organizationId: string;
  assetId: string;
  category: "secret-exposure" | "public-footprint" | "application-security" | "configuration" | "other";
  title: string;
  severity: Severity;
  status: FindingStatus;
  source: string;
  observedAt: string;
  evidenceSummary: string; // Redacted, no raw tokens, passwords, or session data.
  remediation: string;
  financialImpact?: { status: "not-assessed" | "estimated" | "verified"; amountUsd?: number; basis?: string };
}

function normalizeHostname(hostname: string): string {
  const value = hostname.trim().toLowerCase().replace(/\.$/, "");
  if (!/^[a-z0-9.-]+$/.test(value) || value.length > 253 || value.includes("..")) {
    throw new Error("Invalid hostname");
  }
  return value;
}

/** Fail closed: public discovery is never permission for active testing. */
export function assertAssessmentAuthorized(scope: AssessmentScope, now = new Date()): void {
  const hostname = normalizeHostname(scope.hostname);
  if (!scope.organizationId || !scope.assetId) throw new Error("Missing tenant or asset");
  if (scope.mode === "public-footprint") return;
  if (!scope.authorizationId || !scope.approvedBy || !scope.authorizationExpiresAt) {
    throw new Error("Written authorization is required");
  }
  const expiry = new Date(scope.authorizationExpiresAt);
  if (!Number.isFinite(expiry.getTime()) || expiry <= now) {
    throw new Error("Authorization has expired");
  }
  if (!scope.approvedHostnames.some((allowed) => normalizeHostname(allowed) === hostname)) {
    throw new Error("Asset is outside approved scope");
  }
}

/** Keep raw credentials and session material out of user-facing evidence. */
export function redactEvidence(value: string): string {
  return value
    .replace(/\b(?:sk|ghp|gho|ghu|ghs)_[A-Za-z0-9_-]{12,}\b/g, "[REDACTED_SECRET]")
    .replace(/\bBearer\s+[^\s"'<>]+/gi, "Bearer [REDACTED]")
    .replace(/(password|api[_-]?key|access[_-]?token|secret)\s*[:=]\s*[^\s,;]+/gi, "$1=[REDACTED]");
}

export function normalizeFinding(finding: SecurityFinding): SecurityFinding {
  if (!finding.organizationId || !finding.assetId || !finding.source) throw new Error("Invalid finding");
  return {
    ...finding,
    evidenceSummary: redactEvidence(finding.evidenceSummary),
    financialImpact: finding.financialImpact?.status === "not-assessed"
      ? { status: "not-assessed" }
      : finding.financialImpact,
  };
}
