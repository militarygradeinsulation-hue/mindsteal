import type { CompanyWorkspace } from "./types";

/** Prefer the company workspace's explicitly verified site over report provenance. */
export function resolveDetectiveCompanyUrl(workspace?: CompanyWorkspace): string {
  const candidates = [workspace?.website, ...(workspace?.goldenReports ?? [])
    .filter(report => !report.deletedAt)
    .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))
    .flatMap(report => [report.sourceDomain, report.sourceUrl])];
  for (const candidate of candidates) {
    if (!candidate?.trim()) continue;
    try {
      const value = candidate.trim();
      const parsed = new URL(/^https?:\/\//i.test(value) ? value : "https://" + value);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") continue;
      if (!parsed.hostname.includes(".") || parsed.username || parsed.password) continue;
      if (["localhost", "linkedin.com", "www.linkedin.com"].includes(parsed.hostname.toLowerCase())) continue;
      return parsed.origin + "/";
    } catch { /* invalid report provenance is not a company URL */ }
  }
  return "";
}
