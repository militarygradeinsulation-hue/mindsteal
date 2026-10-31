import type { Mindprint } from "../types";
import { citeMindprint } from "./observation-citations";

export interface EvidenceCoverage {
  total: number;
  cited: number;
  needsSource: number;
  coveragePercent: number;
  sourceCount: number;
  missingObservationIds: string[];
}

/** Descriptive provenance coverage, never a psychological accuracy score. */
export function evidenceCoverage(scan: Mindprint): EvidenceCoverage {
  const observations = citeMindprint(scan);
  const cited = observations.filter(o => o.status === "source-backed");
  const sourceIds = new Set(cited.flatMap(o => o.citations.map(c => c.sourceId)));
  return {
    total: observations.length,
    cited: cited.length,
    needsSource: observations.length - cited.length,
    coveragePercent: observations.length ? Math.round(cited.length / observations.length * 100) : 0,
    sourceCount: sourceIds.size,
    missingObservationIds: observations.filter(o => o.status === "needs-source").map(o => o.observationId),
  };
}
