import type { AppState, CompanyGoldenReport, CompanyWorkspace, Mindprint } from "./types";
import { nextGoldenVersion, type GoldenDraft } from "./golden-report";

/** The person's profile owns manually uploaded reports; an employer is optional. */
export function attachGoldenReportToPerson(
  state: AppState,
  personId: string,
  draft: GoldenDraft,
  fileName: string,
  format: CompanyGoldenReport["format"],
  now: string,
  newId: () => string,
): AppState {
  if (!state.mindprints.some(person => person.id === personId)) return state;
  const reportId = newId();
  return {
    ...state,
    mindprints: state.mindprints.map(person => {
      if (person.id !== personId) return person;
      const previous = person.attachedGoldenReports ?? [];
      const report: CompanyGoldenReport = {
        ...draft,
        id: reportId,
        fileName,
        format,
        uploadedAt: now,
        version: nextGoldenVersion(previous, fileName),
        matchedMindprintIds: [personId],
      };
      return {
        ...person,
        attachedGoldenReports: [...previous, report],
        goldenReportIds: [...new Set([...(person.goldenReportIds ?? []), report.id])],
        updatedAt: now,
      };
    }),
  };
}

/** Keep legacy company-linked reports visible alongside direct person uploads. */
export function getPersonGoldenReportLinks(
  person: Mindprint,
  workspaces: readonly CompanyWorkspace[],
): Array<{ report: CompanyGoldenReport; workspaceName?: string }> {
  const seen = new Set<string>();
  const linked: Array<{ report: CompanyGoldenReport; workspaceName?: string }> = [];
  const add = (report: CompanyGoldenReport, workspaceName?: string) => {
    if (report.deletedAt || seen.has(report.id)) return;
    seen.add(report.id);
    linked.push({ report, ...(workspaceName ? { workspaceName } : {}) });
  };
  for (const report of person.attachedGoldenReports ?? []) add(report);
  for (const workspace of workspaces) {
    if (workspace.deletedAt) continue;
    for (const report of workspace.goldenReports ?? []) {
      if (report.matchedMindprintIds?.includes(person.id) || person.goldenReportIds?.includes(report.id))
        add(report, workspace.name);
    }
  }
  return linked;
}
