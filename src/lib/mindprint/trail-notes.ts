// Private notes are scoped to the owner vault and person. Keep them outside
// Mindprint so a shared report, résumé or assistant request cannot include them.
export interface TrailNote {
  id: string;
  mindprintId: string;
  updatedAt: string;
  deleted?: boolean;
  /** Explicitly opted-in first-person conversation statement, not a life event. */
  reflection?: boolean;
  target: string;
  title: string;
  date: string;
  kind: "Life event" | "Decision";
  event: string;
  context: string;
  reason: string;
  feeling: string;
  question: string;
  outcome: string;
  link: string;
  connection: string;
  reported: boolean;
  source: string;
}
export const blankNote: TrailNote = {
  id: "",
  mindprintId: "",
  updatedAt: "",
  target: "",
  title: "",
  date: "",
  kind: "Life event",
  event: "",
  context: "",
  reason: "",
  feeling: "",
  question: "",
  outcome: "",
  link: "",
  connection: "",
  reported: false,
  source: "",
};
export function validTrailDate(v: string) {
  if (!/^(?:19|20)\d{2}(?:-\d\d-\d\d)?$/.test(v)) return false;
  if (v.length === 4) return true;
  return Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
}
export function mergeTrailNotes(...groups: unknown[]): TrailNote[] {
  const out = new Map<string, TrailNote>();
  for (const group of groups) {
    if (!Array.isArray(group)) continue;
    for (const row of group) {
      if (
        !row ||
        typeof row !== "object" ||
        typeof row.id !== "string" ||
        !/^trail_[a-z0-9_-]{5,80}$/i.test(row.id) ||
        typeof row.mindprintId !== "string" ||
        !row.mindprintId ||
        row.mindprintId.length > 160 ||
        typeof row.updatedAt !== "string" ||
        !Number.isFinite(Date.parse(row.updatedAt))
      )
        continue;
      const str = (key: string, n = 650) =>
        typeof row[key] === "string" ? row[key].trim().slice(0, n) : "";
      const n = {
        ...blankNote,
        id: row.id,
        mindprintId: row.mindprintId,
        updatedAt: new Date(row.updatedAt).toISOString(),
      };
      if (row.deleted === true) n.deleted = true;
      else {
        n.target = str("target", 110);
        n.title = str("title", 100);
        if(row.reflection === true) n.reflection = true;
        n.event = str("event",n.reflection?2500:650);
        if (!n.target && (!n.title || !n.event)) continue;
        n.kind = row.kind === "Decision" ? "Decision" : "Life event";
        n.date = !n.reflection&&validTrailDate(str("date")) ? str("date") : "";
        n.reason = str("reason");
        n.context = str("context");
        n.outcome = str("outcome");
        n.feeling = str("feeling");
        n.question = str("question");
        n.source = str("source", 300);
        n.link = str("link", 110);
        n.connection = str("connection");
        n.reported = row.reported === true && !!n.source;
        if (!n.connection || n.link === n.id || n.link === n.target) n.link = "";
      }
      const key = JSON.stringify([n.mindprintId, n.id]),
        prior = out.get(key);
      if (!prior || n.deleted || (!prior.deleted && n.updatedAt > prior.updatedAt)) out.set(key, n);
    }
  }
  return [...out.values()];
}

// A previous release or a second tab may submit an incomplete note list.
// Only reconcile within the authenticated owner's vault. A deleted profile
// must drop its notes, and a removed note must stay removed on later saves.
export function notesForVaultSave(
  people: readonly { id: string; demo?: boolean }[],
  current: unknown,
  incoming: unknown,
) {
  const keep = new Set(people.filter((p) => p && !p.demo).map((p) => p.id));
  return mergeTrailNotes(current, incoming).filter((n) => keep.has(n.mindprintId));
}

// Profile merges already move annotations. Move their Decision Lab targets
// with them, or leave both profiles intact if the lab cannot represent the result.
export function mergedTrailDecisions(
  people: readonly Pick<import("./types").Mindprint, "decisionCases">[],
) {
  const cases = new Map<string, import("./decision-evidence-lab").ProfessionalDecisionCase>();
  for (const person of people) {
    for (const item of person.decisionCases ?? []) {
      const old = cases.get(item.id);
      if (old && JSON.stringify(old) !== JSON.stringify(item)) return null;
      cases.set(item.id, item);
    }
  }
  return cases.size <= 100 ? [...cases.values()] : null;
}

// Private trail notes about another person must not carry special-category
// details (health, family, beliefs, legal or money trouble) into exports.
// Matching is deliberately literal: a flag asks the owner to check the note,
// it never infers anything about the person.
const SENSITIVE: [label: string, pattern: RegExp][] = [
  ["health", /\b(?:diagnos\w*|illness|ill with|sick leave|cancer|tumou?r|surgery|surgical|hospital\w*|chemo\w*|therapy|therapist|counsel(?:l)?ing|psychiatr\w*|depress\w*|anxiety|panic attacks?|medicat\w*|prescri\w*|pregnan\w*|miscarriage|fertility|ivf|rehab|addict\w*|sober|sobriety|alcoholi\w*|eating disorder|disabilit\w*|adhd|autis\w*|mental health|heart attack)\b/i],
  ["family or relationships", /\b(?:divorc\w*|separated from|custody|affair|marriage|married|wedding|engaged to|spouse|girlfriend|boyfriend|dating|newborn|(?:my|her|his|their) (?:wife|husband|partner|kids?|children|son|daughter|baby|mother|father|mom|dad|parents?|family))\b/i],
  ["bereavement", /\b(?:died|death of|passed away|funeral|grief|grieving|bereave\w*|widow\w*)\b/i],
  ["religion", /\b(?:church|mosque|synagogue|temple|religio\w*|faith|prayer|pray(?:ed|ing)?|bible|quran|torah|bapti\w*|converted to)\b/i],
  ["politics", /\b(?:political|politics|democrat\w*|republican\w*|voted (?:for|against)|election|ballot|left-wing|right-wing|activis\w*)\b/i],
  ["sexuality or gender", /\b(?:gay|lesbian|bisexual|transgender|queer|sexual\w*|sex life|came out)\b/i],
  ["legal trouble", /\b(?:arrest\w*|convict\w*|jail|prison|dui|dwi|probation|criminal|charged with|police)\b/i],
  ["money trouble", /\b(?:bankrupt\w*|foreclos\w*|evict\w*|debt collect\w*|in debt|owes? money|garnish\w*)\b/i],
  ["immigration", /\b(?:immigra\w*|visa status|deport\w*|undocumented|asylum|green card)\b/i],
];
export function sensitiveTopics(
  note: Partial<Pick<TrailNote, "title" | "event" | "context" | "reason" | "feeling" | "question" | "outcome" | "connection">>,
): string[] {
  const text = [note.title, note.event, note.context, note.reason, note.feeling, note.question, note.outcome, note.connection]
    .filter((v): v is string => typeof v === "string")
    .join(" \n ");
  if (!text.trim()) return [];
  return SENSITIVE.filter(([, re]) => re.test(text)).map(([label]) => label);
}
