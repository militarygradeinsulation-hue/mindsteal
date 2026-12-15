import type { Mindprint } from "./types";
import { professionalRecords } from "./profile-outputs";
import { normalizeDecisionCases } from "./decision-evidence-lab";
import { mergeTrailNotes, validTrailDate, type TrailNote } from "./trail-notes";
import { normalizedText } from "./facts-only";
import { reconstructEventDates,chartDate,type DateResolution } from "./date-reconstruction";
import { roleSpans,matchRoleSpan,datingSources,publishedDate,isSkillList,isPageBoilerplate,isNavigationRun,inPublisherSection } from "./trail-dating";
export const palette = {
  Career: "#42e5ff",
  Education: "#c1a1ff",
  Work: "#61e6b7",
  Decision: "#ffb642",
  "Life event": "#ff95b1",
};
export type TrailKind = keyof typeof palette;
export type Moment = {
  id: string;
  kind: TrailKind;
  title: string;
  detail: string;
  date: string;
  period?: string;
  dateResolution?: DateResolution;
  source: string;
  sourceKey?: string;
  terms?: string[];
  url?: string;
  origin: "Profile" | "Decision lab" | "Private entry";
  reason?: string;
  context?: string;
  outcome?: string;
  alternatives?: string;
  note?: TrailNote;
  prior?: string;
};
export const shorten = (s: string, n = 38) =>
  s.length <= n ? s : s.slice(0, n - 1).trim() + "…";
function keyFor(text: string) {
  // Never tie a private annotation to a changing array position.
  let a = 2166136261,
    b = 5381;
  for (const c of text) {
    a = Math.imul(a ^ c.charCodeAt(0), 16777619);
    b = Math.imul(b, 33) ^ c.charCodeAt(0);
  }
  return (a >>> 0).toString(36) + "_" + (b >>> 0).toString(36);
}
function explicitYear(s: string) {
  const years = s.match(/\b(?:19|20)\d\d\b/g);
  if (years?.length !== 1) return "";
  // Restrict placement to an event clause. A financial target, publication
  // date, retrieval date or a reference to a different year is not an event.
  const verb =
    "(?:joined|founded|started|launched|decided|chose|changed|built|left|completed|opened|moved|became|graduated|accepted|created|switched|closed|sold|led|began|expanded|returned|introduced|established)";
  const y = years[0];
  if (
    new RegExp(
      "^(?:in |during )?" + y + "[, ]+[^.!?;]{0,55}\\b" + verb + "\\b",
      "i",
    ).test(s) ||
    new RegExp(
      "^[^.!?;]{0,68}\\b" +
        verb +
        "\\b(?:(?!\\b(?:by|until|before|after|since|will|would|target|goal|expected|projected|not|never|plan|next|due)\\b)[^.!?;]){0,80} (?:in|during) " +
        y +
        "\\b",
      "i",
    ).test(s)
  ) {
    if (
      !/\b(?:never|not|would|could|might|plans? to|will|expected to|if)\b/i.test(
        s,
      ) &&
      Number(y) <= new Date().getFullYear()
    )
      return y;
  }
  return "";
}
function titleOf(s: string) {
  const cleaned = s
    .replace(/^(?:in |during )?(?:19|20)\d\d[, ]+/i, "")
    .replace(/^(?:I|We) /, "")
    .split(/\s+(?:because|in order to|so that)\s+/i)[0]
    .replace(/[.!?]$/, "");
  return shorten(cleaned.charAt(0).toUpperCase() + cleaned.slice(1), 68);
}
export function buildLifeTrail(mp: Mindprint, notes: TrailNote[] = []) {
  const rows: Moment[] = [];
  const personal = mergeTrailNotes(notes).filter(
    (n) => n.mindprintId === mp.id && !n.deleted && !n.reflection,
  );
  const records = professionalRecords(mp);
  const career = records.filter((r) => r.layer === "history");
  const seen = new Set<string>();
  for (const r of records) {
    // A source-derived employer affiliation is another index entry for the
    // same documented role, not another life event. Keep genuine affiliations.
    if (
      r.layer === "affiliations" &&
      r.id.startsWith("source-affiliation:") &&
      r.terms.length >= 2 &&
      career.some(c =>
        c.sourceKey === r.sourceKey &&
        c.terms.length >= 2 &&
        normalizedText(c.terms[0]) === normalizedText(r.terms[1]) &&
        normalizedText(c.terms[1]) === normalizedText(r.terms[0]) &&
        (c.dateLabel === r.dateLabel || !r.dateLabel)
      )
    ) continue;
    const passage = r.id.startsWith("passage:");
    if (
      passage &&
      career.some(
        (c) =>
          c.terms
            .filter(Boolean)
            .every((t) =>
              normalizedText(r.detail).includes(normalizedText(t)),
            ) &&
          !/\b(?:because|chose|decided|so that|instead)\b/i.test(r.detail),
      )
    )
      continue;
    // A skills field is not an event; it stays in the profile views.
    if (passage && isSkillList(r.detail)) continue;
    // An organization record for a role already on the trail is the same role, not a second event.
    if (r.layer === "affiliations" && career.some((c) => c.terms.some((t) => normalizedText(t) === normalizedText(r.title)))) continue;
    const isChoice =
      r.layer === "decisions" ||
      /\b(?:decided|opted|chose|selected|switched|rejected|changed|turned down|instead of)\b/i.test(
        r.detail,
      );
    const kind: TrailKind = r.id.startsWith("education:")
      ? "Education"
      : r.layer === "history" || r.layer === "affiliations"
        ? "Career"
        : isChoice
          ? "Decision"
          : "Work";
    const key = keyFor(normalizedText(r.detail));
    if (seen.has(key)) continue;
    seen.add(key);
    const period =
      r.layer === "history"
        ? r.dateLabel?.replace(/^Recorded period: /, "")
        : undefined;
    const date =
      period && r.year ? String(r.year) : passage ? explicitYear(r.detail) : "";
    const reason = passage
      ? r.detail.match(
          /\b(?:because|so that|in order to)\s+([^.!?]{3,260})(?:[.!?]|$)/i,
        )?.[0]
      : undefined;
    rows.push({
      id: "record_" + key,
      kind,
      title: passage ? titleOf(r.detail) : r.title,
      detail: r.detail,
      period,
      date,
      reason,
      source: r.sourceName,
      sourceKey: r.sourceKey,
      terms: r.terms,
      url: r.url,
      origin: "Profile",
    });
  }
  // A dated role line in a saved profile record ("2025-08 - now: board member"
  // under its organization) is a career entry even when the summary dropped it.
  const spans = roleSpans(mp);
  const covered = new Set(rows.filter((r) => r.kind === "Career" || r.kind === "Education").flatMap((r) => matchRoleSpan(r.title + " " + r.detail, spans.filter((x) => !!x.education === (r.kind === "Education")), r.title).spans));
  for (const sp of spans) {
    const kind: TrailKind = sp.education ? "Education" : "Career";
    if (covered.has(sp)) continue;
    const title = sp.title.charAt(0).toUpperCase() + sp.title.slice(1);
    const detail = sp.education ? sp.org + " · " + title : title + " at " + sp.org;
    const key = keyFor(normalizedText(detail));
    if (seen.has(key)) continue;
    seen.add(key);
    const year = sp.start.slice(0, 4);
    rows.push({ id: "role_" + key, kind, title: shorten(sp.education ? sp.org : title, 68), detail, date: "", source: sp.sourceName, sourceKey: sp.sourceKey, url: sp.url, origin: "Profile", terms: [sp.title, sp.org],
      dateResolution: { kind: "stated", year, start: sp.start, end: sp.end, open: sp.open, anchors: [{ year, sourceKey: sp.sourceKey, sourceName: sp.sourceName, url: sp.url, quote: sp.quote }], reason: "The saved profile record lists this role with its dates: " + sp.label + "." } });
  }
  // A dated public appearance (interview, article, episode) is itself an event:
  // the page's own publication date is when it happened.
  const last = mp.subject.name.trim().split(/\s+/).pop()?.toLowerCase() ?? "";
  for (const doc of last.length > 1 ? datingSources(mp) : []) {
    if (["linkedin_manual", "linkedin_connector", "profile_export", "resume", "website"].includes(doc.type) || /linkedin\.com/i.test(doc.url ?? "")) continue;
    const p = publishedDate(doc);
    if (!p) continue;
    const lines = doc.text.slice(0, 8000).split(/\r?\n/).map((l) => l.trim());
    const heading = lines.find((l) => /^#{1,3}\s/.test(l) && l.toLowerCase().includes(last))?.replace(/^#+\s*/, "");
    if (!heading) continue;
    const detail = lines.find((l) => !/^#/.test(l) && l.length > 50 && l.length < 600 && l.toLowerCase().includes(last) && !isPageBoilerplate(l) && !isNavigationRun(l) && !inPublisherSection(doc.text, l, mp.subject.name) && l !== heading && !l.startsWith(heading));
    if (!detail) continue;
    const key = keyFor(normalizedText(detail));
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({ id: "appearance_" + doc.id, kind: "Work", title: shorten(heading, 68), detail, date: "", source: doc.name, sourceKey: "saved:" + doc.id, url: doc.url, origin: "Profile" });
  }
  const dates = new Map(
    (Array.isArray(mp.decisionCases) ? mp.decisionCases : [])
      .filter((c) => c && typeof c.date === "string")
      .map((c) => [c.id, c.date]),
  );
  for (const c of normalizeDecisionCases(mp.decisionCases)) {
    const date = dates.get(c.id) ?? "";
    rows.push({
      id: "case_" + c.id,
      kind: "Decision",
      title: c.title,
      detail: c.decision,
      date: validTrailDate(date) ? date : "",
      source: c.evidenceUrl
        ? "Decision lab · supplied link"
        : "Decision lab entry",
      origin: "Decision lab",
      url: c.evidenceUrl,
      context: [c.situation, c.constraints].filter(Boolean).join(" "),
      reason: c.reason,
      outcome: c.outcome,
      alternatives: c.alternatives,
    });
  }
  const targets = new Map(
    personal
      .filter((n) => n.target)
      .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))
      .map((n) => [n.target, n]),
  );
  for (const n of personal.filter((n) => !n.target)) {
    rows.push({
      id: n.id,
      title: n.title,
      kind: n.kind,
      detail: n.event,
      date: n.date,
      source: n.source || "Entered in this workspace",
      origin: "Private entry",
      note: n,
    });
  }
  const ids = new Set(rows.map((r) => r.id));
  for (const r of rows) {
    r.note = r.note ?? targets.get(r.id);
    if (!r.date && r.note?.date) r.date = r.note.date;
    if (r.note?.link && ids.has(r.note.link) && r.note.link !== r.id)
      r.prior = r.note.link;
  }
  const reconstructed=reconstructEventDates(mp,rows);
  for(const r of rows)r.dateResolution=reconstructed.get(r.id)??r.dateResolution;
  // Same-year records share a time slice. Order within it makes no causal claim.
  return rows.sort(
    (a, b) =>
      (chartDate(a) || "z").localeCompare(chartDate(b) || "z") ||
      a.title.localeCompare(b.title),
  );
}
export function promptsFor(m: Moment, other?: Moment) {
  const subject = "“" + shorten(m.title, 68) + "”";
  const questions = [
    other
      ? "When you compare " +
        subject +
        " with “" +
        shorten(other.title, 68) +
        "”, what changed in how you made decisions?"
      : m.kind === "Decision"
        ? "Take me back to " +
          subject +
          ". What options were still on the table?"
        : "What do you remember most about " + subject + "?",
    m.note?.reason || m.reason
      ? "What made that reason outweigh the alternatives?"
      : "What were you weighing at the time?",
    m.note?.feeling
      ? "You described how you felt then. How, if at all, did that affect your choice?"
      : "What did that moment feel like for you, if you want to share?",
    m.note?.outcome || m.outcome
      ? "Which result surprised you? What would you do differently now?"
      : "What changed afterward, and what stayed the same?",
  ];
  if (other)
    questions.splice(
      1,
      0,
      "Were those events connected? What else could explain what happened?",
    );
  return questions;
}

// Rank exact recurring words in saved event descriptions. No personality,
// sentiment or causal inference is attached to a shared term.
const common = new Set(
  "could would should which about their during after before while first other never every people when where there these those because thing things through started decided became joined changed moving moved plans doing going person statement business professional project work involved already served example related".split(
    " ",
  ),
);
export function echoesFor(
  rows: Moment[],
  active: Moment | undefined,
  subject: string,
) {
  if (!active) return [];
  const ignore = new Set([...common, ...normalizedText(subject).split(/\s+/)]);
  const terms = (m: Moment) =>
    new Set(
      (
        normalizedText(
          [m.detail, m.reason, m.note?.reason, m.note?.context].join(" "),
        ).match(/[\p{L}]{5,}/gu) ?? []
      ).filter((t) => !ignore.has(t)),
    );
  const target = terms(active);
  const hits = rows
    .filter((r) => r.id !== active.id)
    .map((m) => ({ m, words: [...terms(m)].filter((w) => target.has(w)) }))
    .filter((pair) => pair.words.length);
  const counts = new Map<string, number>();
  for (const hit of hits)
    for (const w of hit.words) counts.set(w, (counts.get(w) ?? 0) + 1);
  const score = (words: string[]) =>
    words.reduce((s, w) => s + 1 / (counts.get(w) ?? 1), 0);
  return hits.sort((a, b) => score(b.words) - score(a.words)).slice(0, 3);
}

export const lenses = [
  "All",
  "Reasoning",
  "Feelings",
  "Questions",
  "Outcomes",
] as const;
export type TrailLens = (typeof lenses)[number];
export function lensValue(r: Moment, lens: TrailLens): string {
  switch (lens) {
    case "Reasoning":
      return r.note?.reason || r.reason || r.alternatives || "";
    case "Feelings":
      return r.note?.feeling || "";
    case "Questions":
      return (
        r.note?.question || (!r.note?.reported && r.note?.connection) || ""
      );
    case "Outcomes":
      return r.note?.outcome || r.outcome || "";
    default:
      return r.title;
  }
}
