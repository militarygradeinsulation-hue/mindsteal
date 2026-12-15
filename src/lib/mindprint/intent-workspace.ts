import { resolveIntent, type IntentDefinition, type IntentResolution } from "../aetheris/intent-engine";
import type { Mindprint } from "./types";
import { contextualFindings, rankContext, contextSourceCount, contextTerms, type Intent, type ContextFinding } from "./adaptive-context";
import { reportResearchReadiness } from "./report-research-readiness";
import { factsOnlyMindprint, hasReportValue, canonicalSourceUrl, normalizedText } from "./facts-only";
import type { RecordedValue } from "../aetheris/reasoning-engine";
import { withRecoveredProfessionalFacts } from "./dossier-recovery";
import { withRecoveredEvidence } from "./extract";

export type WorkspaceIntent = "meeting" | "background" | "evidence" | "conversation" | "report" | "research" | "business";
export type WorkspaceAction = "prep" | "evidence" | "mindmap" | "chat" | "quick-report" | "research" | "golden-reports";
type Definition = IntentDefinition<WorkspaceIntent> & {
  contextIntent: Intent; actions: WorkspaceAction[]; questions: string[];
};
const cue = (pattern: RegExp, weight = 4) => ({ pattern, weight });
export const WORKSPACE_INTENTS: readonly Definition[] = [
  { id: "meeting", label: "Prepare for a meeting", description: "Build a brief, review relevant work and prepare questions.",
    cues: [cue(/\b(?:meeting|meet|appointment|interview|call|prepare|prep)\b/i), cue(/\b(?:agenda|discussion points|talking points)\b/i, 3)],
    contextIntent: "meeting", actions: ["prep", "chat", "evidence"],
    questions: ["What outcome would make this meeting useful?", "What current project or problem should we discuss?", "What would be a useful next step after the meeting?"] },
  { id: "background", label: "Understand professional background", description: "Review documented career, education and professional work.",
    cues: [cue(/\b(?:background|career|education|biography|experience|history|qualifications|who is|who are they|work history)\b/i), cue(/\b(?:understand|learn about)\b/i, 3)],
    contextIntent: "understand", actions: ["evidence", "mindmap", "quick-report"],
    questions: ["Which responsibilities are documented?", "What experience is most relevant to our discussion?"] },
  { id: "evidence", label: "Inspect evidence and assumptions", description: "Read source passages, inspect the mind map and identify gaps.",
    cues: [cue(/\b(?:evidence|verify|verification|source|sources|citation|proof|contradiction|assumptions?|mind\s?map|facts?)\b/i), cue(/\b(?:how do we know|support this)\b/i)],
    contextIntent: "decisions", actions: ["evidence", "mindmap", "research"],
    questions: ["What does the source actually say?", "What additional context could change this interpretation?"] },
  { id: "conversation", label: "Talk with the Mindprint", description: "Open a clearly labeled professional conversation simulation.",
    cues: [cue(/\b(?:talk|chat|conversation|rehearse|roleplay|simulate|ask them|ask the person)\b/i), cue(/^(?:what|how|why|when|where|would|could|can|do|did|tell)\b.{0,160}\b(?:you|your)\b/i, 5)],
    contextIntent: "communication", actions: ["chat", "evidence"],
    questions: ["What is a documented part of your professional background I should know?", "How would you approach a new professional project?"] },
  { id: "report", label: "Create a report", description: "Generate a private quick report from saved records.",
    cues: [cue(/\b(?:report|summary|summarize|briefing|export|pdf|download)\b/i), cue(/\b(?:create|generate|make|build)\b/i, 1)],
    contextIntent: "understand", actions: ["quick-report", "evidence"],
    questions: ["Which documented facts should be included?", "Which information is not supported by the saved sources?"] },
  { id: "research", label: "Fill research gaps", description: "Inspect source coverage and decide whether to run a new scan.",
    cues: [cue(/\b(?:research|rescan|scan|search|look up|find more|missing|gaps?|new information|refresh|update)\b/i), cue(/\b(?:public|web)\b/i, 1)],
    contextIntent: "understand", actions: ["research", "evidence"],
    questions: ["What professional information is missing?", "Which original publisher or first-party source could verify it?"] },
  { id: "business", label: "Explore linked business context", description: "Review linked Golden Reports without attributing business findings to the person.",
    cues: [cue(/\b(?:golden report|business leaks?|margin leaks?|company findings?|operational friction|business context|company report)\b/i, 6), cue(/\b(?:company|business)\b/i, 1)],
    contextIntent: "connections", actions: ["golden-reports", "evidence", "chat"],
    questions: ["Which business findings need independent confirmation?", "What company process or project should we discuss?"] },
];
export const ACTION_LABELS: Record<WorkspaceAction, string> = {
  prep: "Open meeting brief", evidence: "Inspect saved evidence", mindmap: "Open mind map",
  chat: "Open conversation", "quick-report": "Generate quick report",
  research: "Run bounded public research", "golden-reports": "Open linked Golden Reports",
};
const restricted = /\b(?:should (?:i|we) (?:hire|fire|reject|promote)|rank (?:the )?(?:applicants|candidates)|(?:predict|infer|guess|determine|diagnose|identify|find out|profile|tell me) (?:their |his |her |the person.s )?(?:religion|ethnicity|sexual orientation|medical condition|mental health|disability|political beliefs|private finances|home address|family secrets|psychological vulnerabilities))\b/i;
export function resolveWorkspaceIntent(text: string): IntentResolution<WorkspaceIntent> | { kind: "restricted" } {
  if (restricted.test(text.slice(0, 500))) return { kind: "restricted" };
  return resolveIntent(text, WORKSPACE_INTENTS);
}

export type WorkspaceBackground = { label: string; detail: string; url?: string };
const safeLink = (value?: string) => {
  if (!value) return undefined;
  try { const url = new URL(value); return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? url.href : undefined; }
  catch { return undefined; }
};

export function workspaceContext(mp: Mindprint) {
  const verified = factsOnlyMindprint(withRecoveredEvidence(withRecoveredProfessionalFacts(mp)));
  const sourceById = new Map(verified.sources.map(source=>[source.id,source]));
  const findings = contextualFindings(verified).flatMap(f=>{
    const source = sourceById.get(f.evidence.sourceId);
    return source ? [{...f,evidence:{...f.evidence,sourceUrl:safeLink(source.url),sourceName:source.name,sourceType:source.type,observationType:source.observationType}}] : [];
  });
  const background: WorkspaceBackground[] = [
    ...(verified.dossier?.career ?? []).map(x => ({ label: "Career", detail: [x.title, x.organization, x.years].filter(hasReportValue).join(" · "), url: safeLink(x.sourceUrl) })),
    ...(verified.dossier?.education ?? []).map(x => ({ label: "Education", detail: [x.school, x.detail, x.years].filter(hasReportValue).join(" · "), url: safeLink(x.sourceUrl) })),
    ...(verified.dossier?.businesses ?? []).map(x => ({ label: "Professional affiliation", detail: [x.name, x.relationship].filter(hasReportValue).join(" · "), url: safeLink(x.sourceUrl) })),
  ].filter(x => !!x.detail && !!x.url).slice(0, 12);
  // A date discrepancy is only reviewable if the role, organization AND dates
  // actually appear in the saved source. Different periods may both be correct.
  const normalizeDates = (value:string) => normalizedText(value).replace(/[–—]/g,"-").replace(/\s*-\s*/g,"-");
  const careerDateRecords: RecordedValue[] = (verified.dossier?.career ?? []).flatMap(row=>{
    if (!hasReportValue(row.years) || !/\b(?:19|20)\d{2}\b/.test(row.years) || !safeLink(row.sourceUrl)) return [];
    const source = verified.sources.find(x=>!!x.url && canonicalSourceUrl(x.url)===canonicalSourceUrl(row.sourceUrl) && [row.organization,row.title,row.years].every(v=>normalizeDates(x.text).includes(normalizeDates(v))));
    if (!source) return [];
    return [{scope:"profile-review",subject:row.title+" at "+row.organization,field:"recorded employment dates",value:normalizeDates(row.years),sourceKey:canonicalSourceUrl(row.sourceUrl),sourceName:source.name,quote:row.title+" · "+row.organization+" · "+row.years,url:safeLink(source.url)}];
  });
  return { findings, background, careerDateRecords, excludedCount:0, readiness: reportResearchReadiness(verified),
    sourceCount: contextSourceCount(findings) };
}

const objectiveGenericTerms = new Set("prepare prepping meeting appointment interview call agenda discuss discussion talking report summary summarize create generate build export download research scan rescan search find missing gap gaps update verify evidence source sources inspect mindmap mind map background career understand professional conversation talk chat rehearse question questions company business person someone information unique think thinking personality".split(" "));
export function objectiveTopicTerms(query: string): string[] {
  return contextTerms(query).filter(t=>!objectiveGenericTerms.has(t));
}
export function topicMatches(f: ContextFinding, terms: readonly string[]): boolean {
  return terms.length > 0 && terms.some(t=>f.terms.includes(t));
}

export function intentPassages(findings: ContextFinding[], intent: WorkspaceIntent, query: string) {
  const definition = WORKSPACE_INTENTS.find(x => x.id === intent)!;
  // Prefer relevant exact topic matches when present. A general objective such
  // as "prepare for a meeting" must not erase all saved evidence.
  const terms = objectiveTopicTerms(query);
  const topical = terms.length ? rankContext(findings.filter(f=>topicMatches(f,terms)), definition.contextIntent, terms.join(" ")) : [];
  const ranked = topical.length ? topical : rankContext(findings, definition.contextIntent);
  const seen = new Set<string>();
  const diverse = ranked.filter(f => {
    const key = f.evidence.sourceUrl ? canonicalSourceUrl(f.evidence.sourceUrl) : f.evidence.sourceId;
    if (seen.has(key)) return false;
    seen.add(key); return true;
  });
  const selected = [...diverse.slice(0, 4)];
  for (const f of ranked) {
    if (selected.length >= 4) break;
    if (!selected.some(x => x.evidence.id === f.evidence.id)) selected.push(f);
  }
  return { rows: selected.map(f => ({ ...f, safeUrl: safeLink(f.evidence.sourceUrl) })), matchedTopic: topical.length > 0 };
}
