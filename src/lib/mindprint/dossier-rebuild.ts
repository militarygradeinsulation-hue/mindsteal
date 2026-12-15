import type { Mindprint } from "./types";
import { factsOnlyMindprint } from "./facts-only";

/**
 * Saved, identity-bound source text for a no-cost re-analysis. Namesake pages,
 * search previews and people-search brokers are already excluded by the facts-only
 * projection. Longest sources first; bounded to the synthesis cap.
 */
export function rebuildInputs(mp: Mindprint): { url: string; title: string; text: string }[] {
  const bound = factsOnlyMindprint(mp).sources;
  const seen = new Set<string>();
  return bound
    .filter(s => (s.text ?? "").trim().length >= 80)
    .sort((a, b) => b.text.length - a.text.length)
    .flatMap(s => {
      const url = s.url?.trim() || `source:${s.id}`;
      const key = url + "|" + s.text.slice(0, 200);
      if (seen.has(key)) return [];
      seen.add(key);
      return [{ url, title: s.name.slice(0, 240), text: s.text.slice(0, 24000) }];
    })
    .slice(0, 35);
}

/** A profile benefits from a rebuild when it has saved text but no cited hypotheses. */
export function needsRebuild(mp: Mindprint): boolean {
  if (mp.demo || rebuildInputs(mp).length === 0) return false;
  const d = factsOnlyMindprint(mp).dossier;
  return !d || !(d.inferences?.length) || !d.psychology.overview;
}
