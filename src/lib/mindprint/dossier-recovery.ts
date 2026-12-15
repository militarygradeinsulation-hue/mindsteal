import type { Mindprint, SourceType } from "./types";
import { factualDossier } from "./professional-facts";
import { mergeDossierBackground } from "./dossier-merge";
import { linkedInProfileSlug } from "./public-source-discovery";
import { isIdentityBoundSource, isStructuredProfessionalRecord } from "./facts-only";

const BIOGRAPHICAL_SOURCES = new Set<SourceType>([
  "linkedin_connector", "linkedin_manual", "profile_export",
]);

/**
 * Recover literal background sections already captured for this saved person.
 * This performs no request, supplies no missing biography, and leaves the
 * persisted record untouched until the owner regenerates or updates it.
 */
export function withRecoveredProfessionalFacts(mp: Mindprint): Mindprint {
  const target = linkedInProfileSlug(mp.subject?.linkedinUrl ?? "");
  if (!target) return mp;
  const docs = (Array.isArray(mp.sources) ? mp.sources : []).flatMap(source => {
    if (!source || (!BIOGRAPHICAL_SOURCES.has(source.type) && !isStructuredProfessionalRecord(source)) || !isIdentityBoundSource(source, mp) ||
        typeof source.text !== "string" || !source.text.trim() || typeof source.url !== "string") return [];
    const sourceProfile = linkedInProfileSlug(source.url);
    // A general article can mention other people's education. Literal recovery
    // is limited to the saved subject's exact profile; broader web biographies
    // continue through the identity-aware structured extraction pass.
    if (sourceProfile !== target) return [];
    return [{ url: source.url, title: source.name, text: source.text }];
  });
  const recovered = factualDossier(docs, mp.dossier?.generatedAt || mp.updatedAt || mp.createdAt);
  if (!recovered) return mp;
  const dossier = mp.dossier
    ? mergeDossierBackground(recovered, mp.dossier, {
      previousSubject: mp.subject, incomingSubject: mp.subject,
    })
    : recovered;
  if (!dossier || JSON.stringify(dossier) === JSON.stringify(mp.dossier)) return mp;
  return { ...mp, dossier };
}
