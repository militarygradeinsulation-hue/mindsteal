import type { CompetitiveLandscape, CompetitorMatch } from "./types";

const key = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Preserve existing source-backed rivals while adding new distinct discoveries.
 * Never replace a useful shortlist with an empty, partial or failed refresh. */
export function mergeCompetitiveLandscape(
  existing: CompetitiveLandscape | undefined,
  incoming: CompetitiveLandscape | undefined,
  company: string,
): CompetitiveLandscape | undefined {
  const target = key(company);
  const usable = (value: CompetitiveLandscape | undefined) =>
    value && key(value.company) === target ? value : undefined;
  const old = usable(existing);
  const next = usable(incoming);
  if (!next) return old;
  if (!old) return next;
  const competitors: CompetitorMatch[] = [];
  const seen = new Set<string>();
  for (const match of [...old.competitors, ...next.competitors]) {
    const identity = key(match.name);
    if (!identity || seen.has(identity) || !/^https:\/\//i.test(match.evidenceUrl)) continue;
    seen.add(identity);
    competitors.push(match);
  }
  return {
    ...old,
    ...next,
    company: old.company,
    companyWebsiteUrl: next.companyWebsiteUrl || old.companyWebsiteUrl,
    companyLinkedInUrl: next.companyLinkedInUrl || old.companyLinkedInUrl,
    competitors: competitors.slice(0, 3),
    status: competitors.length === 3 ? "complete" : competitors.length ? "partial" : next.status,
    sourceCount: Math.max(old.sourceCount, next.sourceCount),
    note: competitors.length
      ? "Source-linked comparison candidates retained from prior and new research. Verify current competitive overlap."
      : next.note || old.note,
  };
}
