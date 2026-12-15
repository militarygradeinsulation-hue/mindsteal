import type { Mindprint } from "./types";
import { buildIntelligenceScene, type SceneRecord } from "./intelligence-view";
import { hasReportValue, normalizedText } from "./facts-only";

const clean = (s?: string) =>
  hasReportValue(s) ? s!.replace(/\s+/g, " ").trim() : "";
const unique = (list: string[]) => [...new Set(list.filter(Boolean))];
const short = (s: string, limit = 215) =>
  s.length <= limit ? s : s.slice(0, limit).replace(/\s+\S*$/, "") + "…";
const quote = (r: SceneRecord) => "“" + short(r.detail) + "”";
const privateText =
  /(?:[\w.+-]+@[\w.-]+\.\w+|(?:\d[ ().-]*){10}|\b(?:mobile phone|home address|private notes|personal email)\b)/i;

// Share the graph's literal passage, identity, field and date checks. Only use
// professional sources. Meeting transcripts and owner observations stay private.
export function professionalRecords(mp: Mindprint) {
  if (!mp.sources?.length) return [];
  const sources = mp.sources.filter(
    (s) =>
      !["meeting_notes", "meeting_transcript"].includes(s.type) &&
      s.id !== "src_owner_observations",
  );
  const keys = new Set(sources.map((s) => "saved:" + s.id));
  const seen = new Set<string>();
  return buildIntelligenceScene(
    { ...mp, sources, evidence: mp.evidence ?? [] },
    [],
  ).records.filter((r) => {
    if (
      !r.sourceKey ||
      !keys.has(r.sourceKey) ||
      ![
        "history",
        "work",
        "communication",
        "decisions",
        "affiliations",
      ].includes(r.layer) ||
      r.id.startsWith("employer:") ||
      privateText.test(r.detail) ||
      !clean(r.detail)
    )
      return false;
    const key = normalizedText(r.detail).replace(/[^\p{L}\p{N}]/gu, "");
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

type Angle = {
  topic: string;
  question: string;
  follow: string;
  proof: string;
  source: SceneRecord;
};
const prompts: [RegExp, string, string, string][] = [
  [
    /\b(?:customer feedback|customer complaints?|client feedback|customer interviews?)\b/i,
    "What did a customer tell you that changed your mind?",
    "What did you change first?",
    "one customer request and the decision it changed",
  ],
  [
    /\b(?:supply costs?|budget|margins?|cash flow|pricing|expenses?|profitability)\b/i,
    "What was the first number that made you question the plan?",
    "Which cost would you still protect?",
    "a breakdown of the original estimate and the actual cost",
  ],
  [
    /\b(?:regional expansion|expansion|scaling|growth|new markets?)\b/i,
    "How do you know when to slow down, even if demand is there?",
    "What would make you speed up again?",
    "an example of demand compared with delivery capacity",
  ],
  [
    /\b(?:artificial intelligence|automation|machine learning|AI)\b/i,
    "What is the last part of the job you would hand to a machine?",
    "Who catches the mistakes?",
    "one task before and after automation",
  ],
  [
    /\b(?:delivery capacity|project delivery|operations|production|scheduling|manufacturing|supply chain)\b/i,
    "Where does a job get stuck even when everyone does their part?",
    "Who usually spots it first?",
    "one job from the first request to completion",
  ],
  [
    /\b(?:hiring|coaching|leadership|training|mentoring|team building)\b/i,
    "When did someone on your team see something you missed?",
    "What did you let them do differently?",
    "one decision a team member made independently",
  ],
  [
    /\b(?:founded|co-founded|launched|founder|entrepreneurship)\b/i,
    "What did you have to figure out before anyone would pay you?",
    "What surprised you about the first customer?",
    "an early customer problem and how it was resolved",
  ],
  [
    /\b(?:marketing|advertising|sales|branding|campaigns?|audience)\b/i,
    "Which signal tells you that people care enough to act?",
    "Which number looks good but tells you very little?",
    "a real campaign and the action people took",
  ],
  [
    /\b(?:engineering|software|product design|development|prototype|technology)\b/i,
    "What did the first real user do that you never expected?",
    "What did you rebuild after that?",
    "a design change and its test result",
  ],
];
function angles(records: SceneRecord[]) {
  const rank = (r: SceneRecord) =>
    (r.layer === "decisions"
      ? 10
      : r.layer === "work"
        ? 6
        : r.layer === "communication"
          ? 4
          : 0) +
    (/\b(because|instead|decided|built|changed|led|reduced)\b/i.test(r.detail)
      ? 3
      : 0) +
    (/\d+%/.test(r.detail) ? 2 : 0);
  const history = records.filter((r) => r.layer === "history");
  const sorted = records
    .filter(
      (r) =>
        !r.id.startsWith("passage:") ||
        !history.some((h) =>
          h.terms
            .filter(Boolean)
            .every((t) => normalizedText(r.detail).includes(normalizedText(t))),
        ),
    )
    .sort((a, b) => rank(b) - rank(a));
  const result: Angle[] = [];
  const used = new Set<string>();
  const projects = new Set<string>();
  for (const source of sorted) {
    const { detail, terms, id } = source;
    const phrase = detail.match(
      /\b(?:built|created|changed|launched|introduced|managed|designed|replaced|developed|implemented|led|improved|expanded|reduced)\s+(?:(?:our|the|my|a|an)\s+)?([^,.;:!?]{4,64}?)(?=\s+(?:to|for|because|with|when|at|in|from|and|so|by)\b|[.,;:!?]|$)/i,
    )?.[1];
    const prompt = prompts.find(
      ([pattern]) => pattern.test(detail) && !used.has(pattern.source),
    );
    const career = id.startsWith("career:"),
      education = id.startsWith("education:"),
      affiliation = id.startsWith("affiliation:");
    let topic = "",
      question = "",
      follow = "",
      proof = "";
    if (career || education || affiliation) {
      topic = career ? terms[0] + " at " + terms[1] : terms[0];
      question = career
        ? "What did you learn as " +
          terms[0] +
          " at " +
          terms[1] +
          " that you still use?"
        : education
          ? "What did you learn at " +
            topic +
            " that you had to rethink on the job?"
          : "What was your part in the work at " + topic + "?";
      if (career && result.some((a) => a.source.id.startsWith("career:")))
        question =
          "Take me back to " +
          terms[1] +
          ". Which part of the " +
          terms[0] +
          " job did you have to learn the hard way?";
      follow = career
        ? "Which responsibility surprised you most?"
        : "Can you take me to a moment when that mattered?";
      proof = "one example from " + topic;
    } else if (prompt) {
      const [pattern, q, f, p] = prompt;
      used.add(pattern.source);
      topic = detail.match(pattern)![0];
      question = q;
      follow = f;
      proof = p;
      if (phrase && !pattern.test(phrase)) {
        question = projects.has(normalizedText(phrase))
          ? q
          : "The phrase “" + phrase + "” caught my attention. " + q;
        projects.add(normalizedText(phrase));

        proof = p + " related to “" + phrase + "”";
      }
    } else {
      const anchor = terms.find(
        (t) =>
          t.length > 4 &&
          normalizedText(detail).includes(normalizedText(t)) &&
          !/^(served|worked|about|their|these|there|other|using|through|which|where|because|would|could|should|before|after|changed|being|really|professional|doing|including)$/i.test(
            t,
          ),
      );
      topic = phrase || anchor || "The story behind the work";
      const hook = phrase || short(detail, 84);
      question =
        source.layer === "decisions"
          ? "When you think about “" +
            hook +
            "”, what options did you rule out?"
          : "I want to ask about this line. “" +
            hook +
            "” What was happening behind the scenes?";
      follow =
        source.layer === "decisions"
          ? "What would have changed your decision?"
          : "What did you personally do next?";
      proof = "a specific outcome related to “" + topic + "”";
    }
    if (used.has(normalizedText(topic))) continue;
    used.add(normalizedText(topic));
    result.push({ topic, question, follow, proof, source });
    if (result.length === 9) break;
  }
  // Prefer different original records before drawing a second topic from one.
  const keys = new Set<string>();
  const first = result.filter((a) => {
    if (keys.has(a.source.sourceKey!)) return false;
    keys.add(a.source.sourceKey!);
    return true;
  });
  return [...first, ...result.filter((a) => !first.includes(a))];
}
function identity(mp: Mindprint) {
  const name = clean(mp.subject.name),
    company = clean(mp.subject.company),
    role = clean(mp.subject.role);
  const context = company
    ? "at " + company
    : role
      ? "in your role as " + role
      : "in your work";
  const first = name.split(" ")[0];
  return {
    name,
    company,
    role,
    context,
    first,
    opening:
      (first ? first + ", what" : "What") +
      " is taking most of your attention " +
      context +
      " right now?",
  };
}
export function executiveBrief(mp: Mindprint) {
  const { name, role, company, opening, context } = identity(mp);
  const focus = angles(professionalRecords(mp)).slice(0, 3);
  const main = focus[0];
  const read = focus.map(
    ({ source: r }) =>
      (r.id.startsWith("passage:") ? quote(r) : r.detail) +
      " · " +
      r.sourceName,
  );
  const askThem = unique([
    ...focus.slice(1).map((a) => a.question),
    ...focus.map((a) => a.follow),
  ]).slice(0, 3);
  return {
    read: read.length
      ? read
      : [[name, role, company].filter(Boolean).join(" · ")],
    leadWith: focus.map((a) => a.topic),
    proof: unique(focus.map((a) => a.proof)),
    askThem,
    opening: main ? main.question : opening,
    nextStep: main
      ? "Ask " +
        name +
        " which part of “" +
        main.topic +
        "” deserves a closer look " +
        context +
        ". Agree on one example to review together."
      : "Confirm what " +
        name +
        " is responsible for " +
        context +
        " before preparing a proposal.",
    sources: focus.map((a) => a.source),
    do: focus
      .slice(0, 2)
      .map(
        (a) =>
          "Ask how “" + a.topic + "” affects the work " + context + " today.",
      ),
    dont: main
      ? [
          "Check whether “" +
            main.topic +
            "” still matters before treating it as a priority.",
        ]
      : [],
    avoid: [] as string[],
    objections: [] as string[],
    likelyQuestions: [] as string[],
  };
}

export type Cue = {
  topic: string;
  question: string;
  follow: string;
  source?: SceneRecord;
};
export function podcastGuide(mp: Mindprint, minutes: number, angle = "") {
  const { name, context, first, opening } = identity(mp);
  const topics = angles(professionalRecords(mp));
  const request = angle.trim().slice(0, 100);
  const score = (a: Angle) =>
    request
      .toLowerCase()
      .split(/\W+/)
      .filter(
        (t) => t.length > 2 && normalizedText(a.source.detail).includes(t),
      ).length;
  if (request) topics.sort((a, b) => score(b) - score(a));
  const lead = request || topics[0]?.topic;
  const game =
    lead && !topics[0]?.source.id.startsWith("career:")
      ? "Your best performer on a project about " +
        lead +
        " gets results but leaves everyone else fixing mistakes. Do you hire, coach or fire them?"
      : "Imagine a top performer who hits every target but leaves the team fixing their mistakes. Do you hire, coach or fire them?";
  const blocks: Cue[] = [
    {
      topic: "Meet " + name,
      question: request
        ? "What first got you interested in " + request + "?"
        : opening,
      follow: "What would I see if I followed you through a normal workday?",
    },
    ...topics.slice(0, minutes <= 15 ? 2 : minutes <= 30 ? 4 : 7),
  ];
  if (topics.length < 2)
    blocks.push({
      topic: "Behind the scenes",
      question: "What broke " + context + " that looked fine on paper?",
      follow: "Who noticed first? What did you do about it?",
    });
  if (minutes > 15)
    blocks.push({
      topic: "Hire, coach or fire",
      question: game,
      follow: "You have one minute with them. What do you say first?",
    });
  blocks.push({
    topic: "Last word",
    question: lead
      ? "What is one thing people get wrong about “" + lead + "”?"
      : (first ? first + ", what" : "What") + " should I have asked you?",
    follow: "What could a listener try tomorrow?",
  });
  return blocks.map((b, i) => ({
    ...b,
    minute: Math.floor((i * minutes) / blocks.length),
  }));
}
