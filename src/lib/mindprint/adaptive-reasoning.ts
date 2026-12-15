import { compareRecordedValues, normalizedValue, recommendNextAction, type RecordedValue, type ReviewGap, type ActionRule } from "../aetheris/reasoning-engine";
import { contextTerms, type ContextFinding } from "./adaptive-context";
import { WORKSPACE_INTENTS, ACTION_LABELS, intentPassages, type WorkspaceIntent, type WorkspaceAction, type workspaceContext } from "./intent-workspace";
import { canonicalSourceUrl } from "./facts-only";

export type ReasoningContext = ReturnType<typeof workspaceContext>;
type Gap = ReviewGap<WorkspaceAction>;
const generic = new Set("prepare prepping meeting appointment interview call agenda discuss discussion talking report summary summarize create generate build export download research scan rescan search find missing gap gaps update verify evidence source sources inspect mindmap mind map background career understand professional conversation talk chat rehearse question questions company business person someone information unique think thinking personality".split(" "));
export function objectiveTopicTerms(query: string): string[] {
  return contextTerms(query).filter(t=>!generic.has(t));
}
export function topicMatches(f: ContextFinding, terms: readonly string[]): boolean {
  return terms.length > 0 && terms.some(t=>f.terms.includes(t));
}
export function applyEvidenceReview(context: ReasoningContext, excluded: readonly string[]): ReasoningContext {
  if (!excluded.length) return context;
  const ids = new Set(excluded);
  const findings = context.findings.filter(f=>!ids.has(f.evidence.id));
  return {...context,findings,sourceCount:new Set(findings.map(f=>f.evidence.sourceUrl?canonicalSourceUrl(f.evidence.sourceUrl):f.evidence.sourceId)).size};
}
const keyOf = (f: ContextFinding) => f.evidence.sourceUrl ? canonicalSourceUrl(f.evidence.sourceUrl) : f.evidence.sourceId;
export function buildReasoningReview(context: ReasoningContext, intent: WorkspaceIntent, query: string, linkedReports: number, excludedCount = 0) {
  const definition = WORKSPACE_INTENTS.find(x=>x.id===intent)!;
  const terms = objectiveTopicTerms(query);
  const matched = context.findings.filter(f=>topicMatches(f,terms));
  const selected = intentPassages(context.findings,intent,query);
  const relevant = terms.length ? matched : context.findings;
  const gaps: Gap[] = [];
  const gap = (id:string,title:string,detail:string,importance:Gap["importance"],suggestedAction:WorkspaceAction,question:string) =>
    gaps.push({id,title,detail,importance,suggestedAction,question});
  if (!context.findings.length)
    gap("no-passages","No usable professional passages","The selected context contains no source-traceable passage.","blocking","evidence","Which source or document would establish the requested professional fact?");
  if (terms.length && !matched.length)
    gap("topic","Requested topic not located","No selected passage contains the objective's specific search terms. General records cannot establish an answer to this topic.","blocking","evidence","Can you identify the project, date or original source that should be reviewed?");
  if (relevant.length && new Set(relevant.map(keyOf)).size<2)
    gap("breadth","Limited corroboration","The relevant passages come from fewer than two distinct saved source records. Copies and tracking URLs do not count as new records.","review","evidence","What separately published source could confirm this?");
  if (["meeting","background","report"].includes(intent) && !context.background.length)
    gap("background","Background coverage","No source-linked career, education or affiliation entry is available in the current view.","review","evidence","What role, employer or relevant project can be documented?");
  if (["meeting","conversation","evidence"].includes(intent) && !relevant.some(f=>f.link?.kind==="stated reason" || f.link?.kind==="stated purpose"))
    gap("reason","No explicit stated reason in this selection","The records do not establish why a decision was made. Ask about circumstances rather than infer a motive.","review","chat","What reasons and alternatives were considered at the time?");
  if (intent==="business" && !linkedReports)
    gap("business","No linked business record","There is no linked Golden Report for this profile. A company record is not proof of an individual's responsibility.","review","golden-reports","Which existing business report or process record should be linked?");
  if (context.readiness.searchPreviews)
    gap("previews","Unread search previews",context.readiness.searchPreviews+" saved previews lack retrieved page text. Review original sources before treating their snippets as proof.","optional","research","Which original publisher page can be retrieved?");
  if (excludedCount)
    gap("selection","User-adjusted selection",excludedCount+" passage(s) are excluded from this objective only. Saved evidence and original report coverage are unchanged.","optional","evidence","Should any excluded passage be restored?");

  // Compare only explicit reasons for the exact same recorded statement.
  // No generic personality signals, inferred intent, or mere topic co-occurrence.
  const claims: RecordedValue[] = relevant.filter(f=>f.link?.kind==="stated reason" || f.link?.kind==="stated purpose")
    .filter(f=>!!f.link && f.link.statement.trim().split(/\s+/).length>=5)
    .slice(0,160).map(f=>({scope:"profile-review",subject:f.link!.statement,field:f.link!.kind,value:f.link!.context,
      sourceKey:keyOf(f),sourceName:f.evidence.sourceName,quote:f.evidence.rawExcerpt,url:f.evidence.sourceUrl}));
  const reasons = compareRecordedValues("profile-review",claims);
  const dates = compareRecordedValues("profile-review",context.careerDateRecords ?? []);
  const comparisons = [...reasons,...dates].slice(0,6);
  if (comparisons.length) gap("differences","Different recorded accounts","Saved records give different values or stated reasons for a matching record. Context, timing or multiple reasons may explain the difference.","review","evidence","Do these records describe the same event and time period? What additional source could resolve the difference?");

  const actions: WorkspaceAction[] = [...new Set<WorkspaceAction>([...definition.actions,"evidence",...(gaps.some(g=>g.suggestedAction==="research")?["research" as const]:[])])];
  const rules: ActionRule<WorkspaceAction>[] = actions.map(action=>({
    action,label:ACTION_LABELS[action],mode:action==="research"?"provider":action==="chat"||action==="quick-report"?"review":"local",
    available:action!=="mindmap" || context.findings.length>0,
    reason:action==="research"?"Requires explicit confirmation; provider usage may apply.":action==="chat"?"Review the suggested question before sending.":"Open the existing tool; review the result.",
  }));
  const recommendation = recommendNextAction(actions,gaps,rules);
  const questions = [...new Set([...gaps.filter(g=>g.importance!=="optional").map(g=>g.question),...definition.questions])].slice(0,6);
  return {gaps,comparisons,recommendation,questions,terms,matchedCount:matched.length,selectedCount:selected.rows.length};
}
export type ReasoningReview = ReturnType<typeof buildReasoningReview>;
export const comparisonNote = "Different recorded accounts are not confirmed contradictions. Check the source, timing, scope and whether both statements can be true.";
