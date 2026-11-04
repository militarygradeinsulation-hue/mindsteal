import type { Dossier } from "./dossier";
import type { Subject } from "./types";
import { linkedInProfileSlug } from "./public-source-discovery";
import { publicResearchUrl } from "./research-attribution";

export type DossierSubject = Pick<Subject, "name" | "linkedinUrl">;
export type DossierMergeIdentity = { previousSubject: DossierSubject; incomingSubject: DossierSubject };

const text = (value: unknown): string => typeof value === "string" ? value.trim() : "";
const normalized = (value: unknown): string => text(value).normalize("NFKC").toLowerCase().replace(/\s+/g, " ");

/** A saved record is not permission to merge a different person's background. */
export function sameDossierSubject(previous: DossierSubject, incoming: DossierSubject): boolean {
  // Recovery from one saved record may have no name/URL yet. Its two identity
  // references point at the same subject, rather than a new research target.
  if (previous === incoming) return true;
  const previousUrl = text(previous.linkedinUrl), incomingUrl = text(incoming.linkedinUrl);
  const previousSlug = linkedInProfileSlug(previousUrl), incomingSlug = linkedInProfileSlug(incomingUrl);
  if ((previousUrl && !previousSlug) || (incomingUrl && !incomingSlug)) return false;
  if (previousSlug && incomingSlug) return previousSlug === incomingSlug;
  const name = normalized(previous.name);
  return name.split(" ").length >= 2 && !["profile holder", "linkedin member", "unknown person"].includes(name) &&
    name === normalized(incoming.name);
}

const citationUrl = (value: unknown): string | null => {
  const input = text(value);
  const slug = linkedInProfileSlug(input);
  return slug ? `https://www.linkedin.com/in/${slug}` : publicResearchUrl(input);
};
const compatible = (a: unknown, b: unknown): boolean => !text(a) || !text(b) || normalized(a) === normalized(b);
const covers = <T extends { sourceUrl: string }>(complete: T, partial: T): boolean =>
  Object.entries(partial).every(([key, value]) => key === "sourceUrl" || !text(value) || normalized(complete[key as keyof T]) === normalized(value));

function mergeRows<T extends { sourceUrl: string }>(
  previous: T[] | undefined, incoming: T[] | undefined,
  hasIdentity: (row: T) => boolean, matches: (a: T, b: T) => boolean,
): T[] {
  const merged: T[] = [];
  for (const row of [...(Array.isArray(previous) ? previous : []), ...(Array.isArray(incoming) ? incoming : [])]) {
    if (!row || typeof row !== "object" || !hasIdentity(row)) continue;
    const sourceUrl = citationUrl(row.sourceUrl);
    if (!sourceUrl) continue;
    const next = { ...row, sourceUrl };
    const index = merged.findIndex(saved => matches(saved, next) && (
      saved.sourceUrl.replace(/\/+$/, "") === next.sourceUrl.replace(/\/+$/, "") || covers(next, saved) || covers(saved, next)
    ));
    if (index < 0) merged.push(next);
    else if (merged[index].sourceUrl.replace(/\/+$/, "") === next.sourceUrl.replace(/\/+$/, "")) {
      // Captures of the same page may fill one another's missing fields.
      const populated = Object.fromEntries(Object.entries(next).filter(([, value]) => !!text(value)));
      merged[index] = { ...merged[index], ...populated };
    } else if (covers(next, merged[index])) {
      // Switch citations only when the new row independently contains every
      // retained fact. Complementary facts from different pages stay separate.
      merged[index] = next;
    }
  }
  return merged;
}

/** Preserve cited professional facts omitted by a partial same-person refresh.
 * Full synthesis replaces prior analysis; an explicit factual fallback keeps
 * the existing analysis and its original date instead of blanking it.
 */
export function mergeDossierBackground(
  previous: Dossier | null | undefined,
  incoming: Dossier | null | undefined,
  identity: DossierMergeIdentity,
): Dossier | undefined {
  if (!sameDossierSubject(identity.previousSubject, identity.incomingSubject)) return incoming ?? undefined;
  if (!incoming) return previous ?? undefined;
  if (!previous) return incoming;

  const education = mergeRows(previous.education, incoming.education,
    row => !!text(row.school),
    (a, b) => normalized(a.school) === normalized(b.school) && compatible(a.detail, b.detail) && compatible(a.years, b.years));
  const career = mergeRows(previous.career, incoming.career,
    row => !!text(row.organization),
    (a, b) => normalized(a.organization) === normalized(b.organization) && compatible(a.title, b.title) && compatible(a.years, b.years));
  const businesses = mergeRows(previous.businesses, incoming.businesses,
    row => !!text(row.name),
    (a, b) => normalized(a.name) === normalized(b.name) && compatible(a.relationship, b.relationship));

  const sources = new Map<string, Dossier["sources"][number]>();
  for (const source of [...(previous.sources ?? []), ...(incoming.sources ?? [])]) {
    const url = citationUrl(source?.url);
    if (!url) continue;
    const key = url.replace(/\/+$/, "");
    const saved = sources.get(key);
    sources.set(key, { url, title: text(source.title) || saved?.title || url, kind: text(source.kind) || saved?.kind || "" });
  }
  // Older dossiers sometimes cite a valid page omitted from their appendix.
  // Keep the cited row and restore its URL to the source list.
  for (const row of [...education, ...career, ...businesses]) {
    const key = row.sourceUrl.replace(/\/+$/, "");
    if (!sources.has(key)) sources.set(key, { url: row.sourceUrl, title: new URL(row.sourceUrl).hostname, kind: "" });
  }
  const factsOnly = incoming.synthesisStatus === "facts_only";
  const analysis = factsOnly ? previous : incoming;
  const links = new Map<string, Dossier["links"][number]>();
  if (factsOnly) {
    for (const link of [...(previous.links ?? []), ...(incoming.links ?? [])]) {
      const url = citationUrl(link?.url);
      if (!url) continue;
      const key = url.replace(/\/+$/, "");
      if (!links.has(key)) links.set(key, link);
    }
  }
  return {
    ...analysis,
    links: factsOnly ? [...links.values()] : incoming.links,
    education, career, businesses,
    sources: [...sources.values()],
    searchedPages: Math.max(previous.searchedPages || 0, incoming.searchedPages || 0, sources.size),
  };
}
