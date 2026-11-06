export function sharedReportTerms(finding: string, evidence: string): string[] {
  const words = (value: string) => new Set((value.toLowerCase().match(/[a-z]{6,}/g) || []).filter(word => !["company", "report", "person", "source", "finding", "evidence"].includes(word)));
  const observed = words(evidence);
  return [...words(finding)].filter(word => observed.has(word));
}
