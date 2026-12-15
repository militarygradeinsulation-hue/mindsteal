/**
 * Functional zones for the visual brain. Each zone names the cortical area
 * that textbooks commonly associate with a kind of thinking. A record lights a
 * zone only when its own words or its record type match that zone's rule.
 * This is a map of what was written or done, never measured brain activity.
 * Coordinates: +x front, +y top, z side (-1 left hemisphere, +1 right).
 */
export type ZoneId = "decide" | "plan" | "act" | "speak" | "understand" | "evidence" | "remember" | "feel" | "social" | "observe" | "doubt";
export type BrainZone = { id: ZoneId; label: string; area: string; role: string; color: string; x: number; y: number; z: number; question: string };

export const ZONES: readonly BrainZone[] = [
  { id: "decide", label: "Decisions & judgment", area: "Prefrontal cortex", role: "weighing options, choosing, stating reasons", color: "#ffbf69", x: .66, y: .2, z: 1, question: "What options were on the table, and why this one?" },
  { id: "plan", label: "Plans & goals", area: "Dorsolateral prefrontal", role: "planning steps, setting goals and next actions", color: "#65e9ac", x: .44, y: .44, z: -1, question: "What is the next step, and when will the result be reviewed?" },
  { id: "act", label: "Action & execution", area: "Premotor and motor cortex", role: "doing the work, building, leading, running", color: "#42e5ff", x: .1, y: .5, z: 1, question: "What was delivered, and what record shows it?" },
  { id: "speak", label: "Speaking & writing", area: "Broca's area (left frontal)", role: "producing language: talks, posts, interviews", color: "#ff9a6a", x: .36, y: -.06, z: -1, question: "What did they say in their own words, and where?" },
  { id: "understand", label: "Understanding language", area: "Wernicke's area (left temporal)", role: "reading, listening, learning from text", color: "#c1a1ff", x: -.3, y: .02, z: -1, question: "What did they study or read that shaped this?" },
  { id: "evidence", label: "Numbers & evidence", area: "Parietal cortex", role: "quantities, measurement, checking claims", color: "#57d9ff", x: -.36, y: .42, z: 1, question: "Which number or record confirms it?" },
  { id: "remember", label: "Life history & memory", area: "Medial temporal lobe", role: "dated roles, life events, autobiographical memory", color: "#8faaff", x: .02, y: -.3, z: 1, question: "When exactly did this happen, and what came before it?" },
  { id: "feel", label: "Feelings & values", area: "Limbic system", role: "emotion, values, what matters to them", color: "#ff95b1", x: .16, y: -.2, z: -1, question: "How did this feel at the time, and what did it change?" },
  { id: "social", label: "People & affiliations", area: "Temporoparietal junction", role: "relationships, boards, teams, understanding others", color: "#b6f36a", x: -.22, y: .16, z: 1, question: "Who else was involved, and what was their role?" },
  { id: "observe", label: "Sources & observation", area: "Occipital cortex", role: "what was seen or read in saved sources", color: "#9fdcff", x: -.78, y: .04, z: 1, question: "Which source shows this directly?" },
  { id: "doubt", label: "Questions & uncertainty", area: "Anterior cingulate", role: "conflict, open questions, error checking", color: "#ff90bb", x: .34, y: .3, z: 1, question: "What is still unknown, and what is the smallest useful check?" },
];
const byId = new Map(ZONES.map((z) => [z.id, z]));
export const zone = (id: ZoneId) => byId.get(id)!;

const RULES: readonly [ZoneId, RegExp][] = [
  ["decide", /\b(?:decided|decision|chose|choose|opted|selected|because|in order to|so that|instead of|rather than|trade[- ]offs?|weigh(?:ed|ing)?|prioriti[sz]ed?)\b/i],
  ["plan", /\b(?:plan(?:ned|s)? to|next step|goal|strategy|strategic|roadmap|intend to|will (?:test|review|measure|try|build|start|check)|deadline|vision)\b/i],
  ["act", /\b(?:built|launched|led|leads|managed|manages|ran|runs|delivered|founded|started|grew|scaled|operat(?:e|ed|ions)|execut(?:e|ed|ion)|president|director|chief|owner|manager|executive|ceo|coo|cfo)\b/i],
  ["speak", /\b(?:said|says|talks? about|spoke|speaks|interview(?:ed)?|podcast|episode|wrote|writes|posted|presented|keynote|panel|quoted)\b/i],
  ["understand", /\b(?:studied|degree|mba|master|bachelor|phd|doctor(?:ate|al)|university|college|school|course|certif(?:ied|ication)|learned|reading|research)\b/i],
  ["evidence", /\b(?:\d+(?:\.\d+)?\s?%|percent|revenue|\$\s?\d|measured|data|metrics?|evidence|verified|confirm(?:ed)?|tested|results? (?:show|showed))\b/i],
  ["remember", /\b(?:(?:19|20)\d{2}|since|years?|tenure|history|originally|established|former(?:ly)?|previous(?:ly)?|joined|left|retired)\b/i],
  ["feel", /\b(?:felt|feel|feeling|proud|pride|enjoy(?:ed)?|love[ds]?|passion(?:ate)?|frustrat\w+|worried|excited|values?|important to (?:me|us)|care about|believe)\b/i],
  ["social", /\b(?:board|member|chair|team|community|partner(?:ship)?|family business|customers?|clients?|mentor(?:ed|ing)?|network|volunteer\w*|nonprofit|non-profit|food bank|red cross|association)\b/i],
  ["doubt", /\b(?:not sure|uncertain|unknown|whether|what if|might|risk|question|hypothesis|need to find out|unclear)\b/i],
];

export type ZoneHit = { id: ZoneId; why: string };
/** Zones a record or thought lights, strongest first. Each hit quotes the word
 * or record type that put it there. "observe" is the fallback for raw sources. */
export function zonesFor(text: string, kind?: string): ZoneHit[] {
  const hits: ZoneHit[] = [];
  const push = (id: ZoneId, why: string) => { if (!hits.some((h) => h.id === id)) hits.push({ id, why }); };
  const k = (kind ?? "").toLowerCase();
  if (/decision|decisions/.test(k)) push("decide", "Decision record");
  if (/^career|history/.test(k)) push("remember", "Dated role in their history");
  if (/education/.test(k)) push("understand", "Education record");
  if (/life event/.test(k)) push("remember", "Life event");
  if (/affiliation|business/.test(k)) push("social", "Organizational link");
  if (/communication|language/.test(k)) push("speak", "Their own words");
  if (/execution/.test(k)) push("act", "Execution record");
  if (/leadership/.test(k)) push("social", "Leadership record");
  if (/priorit|values?/.test(k)) push("feel", "Stated priorities");
  if (/risk/.test(k)) push("doubt", "Risk record");
  if (/strateg|planning/.test(k)) push("plan", "Strategy record");
  for (const [id, rule] of RULES) {
    const m = text.match(rule);
    if (m) push(id, "“" + m[0] + "”");
  }
  if (/^work/.test(k) && !hits.length) push("act", "Work record");
  if (/sources?/.test(k) || !hits.length) push("observe", hits.length ? "Saved source" : "Saved source material");
  return hits.slice(0, 4);
}

const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
/** A stable point inside a zone. The spread keeps numbered markers in one zone from hiding each other. */
export function zonePoint(id: ZoneId, seed: string) {
  const z = zone(id), h = hash(seed);
  return { x: z.x + ((h % 997) / 996 - .5) * .36, y: z.y + (((h >>> 12) % 997) / 996 - .5) * .28, z: z.z };
}

export type ZoneActivity = { zone: BrainZone; count: number; examples: { text: string; why: string; id?: string }[] };
/** How often each zone is lit across a set of written passages or statements. */
export function zoneActivity(items: readonly { id?: string; text: string; kind?: string }[]): ZoneActivity[] {
  const map = new Map<ZoneId, ZoneActivity>();
  for (const it of items) for (const h of zonesFor(it.text, it.kind)) {
    if (h.id === "observe") continue;
    const a = map.get(h.id) ?? { zone: zone(h.id), count: 0, examples: [] };
    a.count++;
    if (a.examples.length < 3) a.examples.push({ text: it.text, why: h.why, id: it.id });
    map.set(h.id, a);
  }
  return [...map.values()].sort((a, b) => b.count - a.count);
}
