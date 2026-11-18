import type { AutofillResult, AutofillSource } from "./autofill.functions";
import { mergeDossierBackground } from "./dossier-merge";
import { samePublicUrl } from "./source-candidate-review";

/** Preserve each trustworthy source from both stages of a person's scan.
 * In particular, a short second pass must NEVER erase a previously retrieved
 * publisher body or verified quote from the scan input and report. */
export function mergeAutofillResearch(first: AutofillResult, next: AutofillResult): AutofillResult {
  if (!next.ok) return first;
  const firstName = first.name.trim().toLowerCase();
  const nextName = next.name.trim().toLowerCase();
  if (firstName && nextName && firstName !== nextName) return first;

  const sources: AutofillSource[] = [];
  for (const source of [...first.sources, ...next.sources]) {
    const index = sources.findIndex(saved => saved.kind === source.kind && samePublicUrl(saved.url, source.url));
    if (index < 0) { sources.push(source); continue; }
    const earlier = sources[index];
    const laterPage = source.evidenceClass === "page";
    const earlierPage = earlier.evidenceClass === "page";
    const laterText = source.excerpts.join("\n\n").trim().length;
    const earlierText = earlier.excerpts.join("\n\n").trim().length;
    if ((laterPage && !earlierPage) || (laterPage === earlierPage && laterText > earlierText))
      sources[index] = source;
  }
  const facts = new Map<string, NonNullable<AutofillResult["graphEvidence"]>["facts"][number]>();
  for (const fact of [...(first.graphEvidence?.facts || []), ...(next.graphEvidence?.facts || [])]) {
    const key = fact.sourceUrl + "|" + fact.quote.replace(/\s+/g, " ").toLowerCase().trim();
    facts.set(key, fact);
  }
  const graph = first.graphEvidence || next.graphEvidence
    ? { engine: first.graphEvidence?.engine === "scrapegraphai" || next.graphEvidence?.engine === "scrapegraphai"
        ? "scrapegraphai" as const : "local" as const,
      facts: [...facts.values()],
      // Without all originally fetched URLs we cannot claim distinct pages.
      pages: Math.max(first.graphEvidence?.pages || 0, next.graphEvidence?.pages || 0) }
    : undefined;
  const identity = {
    previousSubject: { name: first.name || next.name },
    incomingSubject: { name: next.name || first.name },
  };
  const dossier = mergeDossierBackground(first.dossier, next.dossier, identity) ?? null;
  const candidates = new Map<string, NonNullable<AutofillResult["candidates"]>[number]>();
  for (const candidate of [...(first.candidates || []), ...(next.candidates || [])])
    if (!candidates.has(candidate.url)) candidates.set(candidate.url, candidate);
  return {
    ...first,
    ...next,
    name: next.name || first.name,
    company: next.company || first.company,
    role: next.role || first.role,
    headline: next.headline || first.headline,
    about: next.about || first.about,
    photoUrl: next.photoUrl || first.photoUrl,
    posts: [...new Set([...first.posts, ...next.posts])],
    sources,
    dossier,
    graphEvidence: graph,
    candidates: [...candidates.values()],
    searched: Math.max(first.searched, next.searched),
    researchStats: {
      ...(first.researchStats || { discovered: 0, attributed: 0, forReview: 0, analyzed: 0, queries: 0 }),
      ...next.researchStats,
      queries: (first.researchStats?.queries || 0) + (next.researchStats?.queries || 0),
      // These values describe the broadest pass, not fabricated unique counts.
      discovered: Math.max(first.researchStats?.discovered || 0, next.researchStats?.discovered || 0),
      attributed: Math.max(first.researchStats?.attributed || 0, next.researchStats?.attributed || 0),
      retrieved: Math.max(first.researchStats?.retrieved || 0, next.researchStats?.retrieved || 0),
    },
  };
}
