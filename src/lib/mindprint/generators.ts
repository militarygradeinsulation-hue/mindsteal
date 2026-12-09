// Deterministic generators for strategy, messaging, simulation and briefs.
// Each is a placeholder for an AI service and returns evidence references.
import type { EvidenceRecord, Goal, Mindprint } from "./types";
import type { Claim, Model } from "./model";
import { splitSentences } from "./extract";

const lean = (m: Model, key: string) => m.spectrum.find((s) => s.key === key)?.position ?? 50;
const topProof = (m: Model, n = 3) => m.proof.filter((p) => p.strength > 0).slice(0, n).map((p) => p.label);
const topic = (m: Model, i = 0) => m.attention.terms[i]?.term ?? "their recent focus";
// Decision traits read "Likely/Possible <option>" (or "Not observed" / "Mixed").
// Only an evidenced, non-mixed lean toward the option triggers adaptation.
const traitLeans = (m: Model, label: string, option: RegExp) => {
  const value = m.decisionTraits.find((d) => d.label === label)?.value ?? "";
  return /^(likely|possible)\s/i.test(value) && option.test(value);
};
export const leansRiskManaged = (m: Model) => traitLeans(m, "Risk posture", /risk-managed|cautio/i);
export const leansImplementationFocused = (m: Model) => traitLeans(m, "Implementation concern", /implementation-focused|rollout|implement/i);

export interface StrategyItem { title: string; items: string[]; claim?: Claim }

export function goalStrategy(goal: Goal, m: Model, mp: Mindprint): StrategyItem[] {
  const proof = topProof(m).join(", ") || "clear, specific evidence";
  const concise = lean(m, "length") < 50;
  const data = lean(m, "mode") > 55;
  const risk = m.decisionTraits.find((d) => d.label === "Risk posture");
  const pri = m.priorities[0];
  const base: Record<Goal, StrategyItem[]> = {
    Sell: [
      { title: "Meeting opening", items: [data ? `Open with one quantified result relevant to ${topic(m)}.` : `Open with the customer problem in a short story, then the result.`, concise ? "State the purpose and time box in the first 30 seconds." : "Give context before the ask."], claim: m.spectrum[3].claim },
      { title: "Discovery questions", items: [`What does success look like for ${pri?.label.toLowerCase() ?? "this initiative"} in the next two quarters?`, "Who owns the rollout on your side, and what has derailed past implementations?", "Which metric would you use to decide whether a pilot worked?"], claim: pri },
      { title: "Proof format", items: [`Lead with: ${proof}.`, "Bring a customer reference willing to take a call."], claim: m.proof[0]?.claim },
      { title: "Likely objections", items: [leansRiskManaged(m) ? "Implementation risk and disruption to current operations." : "Whether this is strategic enough to prioritize now.", "Unclear ownership of outcomes on the vendor side.", data ? "Missing or soft ROI numbers." : "Lack of alignment with team priorities."], claim: risk?.claim },
      { title: "Next-step style", items: [m.proof.find((p) => p.key === "proof.pilot" && p.strength > 40) ? "Propose a scoped pilot with pre-agreed success metrics." : "Propose a working session with their operators.", "Confirm owner, date and the decision metric before leaving."] },
    ],
    Recruit: [
      { title: "Role framing", items: [`Frame the role around ${pri?.label.toLowerCase() ?? "impact"} — the most repeated priority signal.`, "Be specific about scope, metrics and decision rights."], claim: pri },
      { title: "Autonomy & mission", items: [m.leadership.find((l) => l.key === "lead.autonomy")?.strength ? "Emphasize ownership and autonomy — both recur in their language." : "Clarify reporting lines and support structure.", "Connect the mission to problems they already write about."] },
      { title: "Evidence to show", items: [`Show: ${proof}.`, "Share real team metrics, not culture slogans."] },
      { title: "Interview questions to expect from them", items: ["How do you measure engineering/operational quality?", "What failed recently, and what changed?", "Who owns outcomes when things break?"] },
    ],
    Partner: [
      { title: "Mutual value", items: [`Anchor on a shared customer problem around ${topic(m)}.`, "Show what each side uniquely brings, in one sentence each."], claim: m.priorities[0] },
      { title: "Credibility", items: [`Trust appears earned through ${m.trust.slice(0, 2).map((t) => t.label.toLowerCase()).join(" and ")}.`] , claim: m.trust[0]?.claim },
      { title: "Alignment", items: ["Propose a joint roadmap in phases.", "Agree on one shared success metric."] },
      { title: "Risk", items: ["Name integration and ownership risks early.", "Offer a small first experiment before any exclusivity."] },
    ],
    Network: [
      { title: "Relevant opening", items: [`Reference their recent content on ${topic(m)} — specifically, not flatteringly.`, "Offer something useful before asking for anything."] },
      { title: "Common-ground pathways", items: m.attention.terms.slice(0, 4).map((t) => `Shared interest: ${t.term}`) },
    ],
    Negotiate: [
      { title: "Information framing", items: [data ? "Present terms with the underlying numbers visible." : "Explain the reasoning behind terms, not just the terms.", concise ? "Put the key number first." : "Walk through context before numbers."], claim: m.spectrum[3].claim },
      { title: "Likely concerns", items: ["Downside protection and exit clauses.", "Implementation timeline guarantees.", "Who is accountable for delivery."] },
      { title: "Sequencing", items: ["Agree on success criteria first.", "Then scope, then price.", "Leave consensus-building time if alignment signals are strong."] },
    ],
    Interview: [
      { title: "Question prediction", items: predictQuestions(m).slice(0, 4).map((q) => q.question) },
      { title: "Examples to prepare", items: ["A measurable result you owned end to end.", "A failure and what you changed.", "A time you simplified a complex system or process."] },
    ],
    "Prepare for Meeting": [
      { title: "Briefing sheet", items: meetingBrief(m, mp, "").read.slice(0, 3) },
      { title: "Lead with", items: meetingBrief(m, mp, "").leadWith },
    ],
    Understand: [
      { title: "What stands out", items: m.synthesis.slice(0, 3) },
      { title: "Open questions", items: m.blindSpots.slice(0, 3) },
    ],
  };
  return base[goal];
}

export interface WhyClaim { text: string; evidence: EvidenceRecord[] }

export function whyEngine(m: Model, mp: Mindprint, aboutMe: string) {
  const aboutWords = new Set((aboutMe.toLowerCase().match(/[a-z]{4,}/g) ?? []));
  const whyThem: WhyClaim[] = m.priorities.slice(0, 3).map((p) => ({ text: `${mp.subject.name} repeatedly signals ${p.label.toLowerCase()} (${p.confidence.label}).`, evidence: p.evidence.slice(0, 3) }));
  const overlaps = m.attention.terms.filter((t) => aboutWords.has(t.term));
  const whyMe: WhyClaim[] = [];
  if (!aboutMe.trim()) whyMe.push({ text: "Add your About Me / Company context in Settings to generate two-sided fit.", evidence: [] });
  for (const o of overlaps.slice(0, 3)) whyMe.push({ text: `Your context mentions "${o.term}", a recurring theme in their content (${o.count} mentions).`, evidence: mp.evidence.filter((e) => e.rawExcerpt.toLowerCase().includes(o.term)).slice(0, 3) });
  if (/\d/.test(aboutMe) && lean(m, "mode") > 55) whyMe.push({ text: "Your context includes quantified results, which matches their evidence-first framing.", evidence: m.spectrum[3].claim.evidence.slice(0, 3) });
  if (/pilot/i.test(aboutMe) && m.proof.find((p) => p.key === "proof.pilot")?.strength) whyMe.push({ text: "You reference a pilot; they publicly favor pilots before scaling.", evidence: m.proof.find((p) => p.key === "proof.pilot")!.claim.evidence.slice(0, 3) });
  if (/api|integrat/i.test(aboutMe) && m.thinking.find((t) => t.key === "think.systems")?.strength) whyMe.push({ text: "Your integration story maps to their systems and implementation concerns.", evidence: m.thinking.find((t) => t.key === "think.systems")!.claim.evidence.slice(0, 3) });
  if (aboutMe.trim() && whyMe.length === 0) whyMe.push({ text: "No clear overlap found between your context and their observable priorities. Consider sharpening your context.", evidence: [] });
  const whyNow: WhyClaim[] = m.timing.map((t) => ({ text: `${t.label}: ${t.statement}`, evidence: t.evidence.slice(0, 3) }));
  const recent = mp.evidence.filter((e) => e.recencyWeight > 0.9);
  if (recent.length) whyNow.push({ text: `${recent.length} signals from the last ~8 weeks — their current focus is visible.`, evidence: recent.slice(0, 3) });
  if (!whyNow.length) whyNow.push({ text: "No observable timing signal. Don't manufacture urgency.", evidence: [] });
  return { whyThem, whyMe, whyNow };
}

export type Variant = "Direct" | "Warm" | "Executive" | "Short" | "Evidence-first" | "Relationship-first";
export const VARIANTS: Variant[] = ["Direct", "Warm", "Executive", "Short", "Evidence-first", "Relationship-first"];

const HEDGES = /\b(just|I think|maybe|perhaps|kind of|sort of|I was wondering if|hopefully|basically)\b\s*/gi;

export function generateVariant(v: Variant, rough: string, m: Model, mp: Mindprint): { text: string; reasons: string[] } {
  const sentences = splitSentences(rough.endsWith(".") || rough.endsWith("?") ? rough : rough + ".");
  const cleaned = sentences.map((s) => s.replace(HEDGES, "").replace(/\s+/g, " ").trim());
  const ask = cleaned.find((s) => /\?|call|meet|chat|time|minutes|demo/i.test(s)) ?? cleaned[cleaned.length - 1] ?? "";
  const rest = cleaned.filter((s) => s !== ask);
  const first = mp.subject.name.split(" ")[0];
  const reasons: string[] = [];
  const proof = topProof(m, 1)[0] ?? "a specific result";
  let text = "";
  switch (v) {
    case "Direct":
      text = `${first} — ${ask}\n\n${rest.slice(0, 2).join(" ")}`;
      reasons.push("Moved the ask to the first line: observed writing states positions early.", "Removed hedging words.");
      break;
    case "Short":
      text = `${first}, ${rest[0] ?? ""} ${ask}`.trim();
      reasons.push(`Compressed to ${Math.min(2, cleaned.length)} sentences: average observed sentence is ${m.language.avgSentenceLength} words.`);
      break;
    case "Executive":
      text = `${first},\n\n• Context: ${rest[0] ?? "—"}\n• Outcome: ${rest[1] ?? "[the measurable result for your team]"}\n• Ask: ${ask}`;
      reasons.push("Structured as context / outcome / ask for fast scanning.");
      break;
    case "Evidence-first":
      text = `${first}, [insert metric: ${proof.toLowerCase()} from a comparable customer].\n\n${rest.join(" ")}\n\n${ask}`;
      reasons.push(`Opens with a proof slot because ${proof.toLowerCase()} is the strongest observed proof preference.`, "You must supply a real number — MINDPRINT never invents results.");
      break;
    case "Warm":
      text = `Hi ${first}, your recent post on ${topic(m)} stuck with me.\n\n${rest.join(" ")}\n\n${ask}`;
      reasons.push(`References a recurring theme (${topic(m)}) without copying their wording.`);
      break;
    case "Relationship-first":
      text = `Hi ${first}, I've been following your thinking on ${topic(m, 1)} and would value your perspective.\n\n${rest.join(" ")}\n\nNo pressure — ${ask.charAt(0).toLowerCase() + ask.slice(1)}`;
      reasons.push("Leads with shared context and lowers pressure.");
      break;
  }
  if (lean(m, "mode") > 55 && !/\d/.test(text)) reasons.push("Warning: no numbers present — this reader appears to favor data.");
  if (m.friction.some((f) => f.label === "Excessive hype") && /revolution|game.?chang|cutting.?edge|AI-powered|transform/i.test(text)) reasons.push("Warning: hype language detected; they publicly push back on hype.");
  return { text: text.trim(), reasons };
}

export function mimicryCheck(text: string, mp: Mindprint) {
  const corpus = mp.sources.map((s) => s.text.toLowerCase()).join(" ");
  const words = text.toLowerCase().match(/[a-z']+/g) ?? [];
  const hits: string[] = [];
  for (let i = 0; i < words.length - 3; i++) {
    const g = words.slice(i, i + 4).join(" ");
    if (corpus.includes(g) && !hits.includes(g)) hits.push(g);
  }
  return { hits, excessive: hits.length >= 2 };
}

export interface PredictedQuestion { category: string; question: string; claim: Claim }

export function predictQuestions(m: Model): PredictedQuestion[] {
  const q: PredictedQuestion[] = [];
  const add = (key: string, category: string, question: string) => {
    const c = [...m.proof, ...m.trust, ...m.thinking].find((x) => x.key === key)?.claim ?? m.risk.find((r) => r.key === key)?.claim ?? m.decisionTraits.find((d) => d.claim.key === key)?.claim;
    if (c && c.evidence.length) q.push({ category, question, claim: c });
  };
  add("proof.roi", "ROI & payback", "What is the payback period, and how did you calculate it?");
  add("decision.implementation", "Implementation", "What does week three of the rollout look like, and who owns it?");
  add("risk.cautious", "Risk", "What happens when this fails, and how do we roll back?");
  add("proof.peer", "References", "Which comparable company has run this for 90+ days?");
  add("think.systems", "Architecture", "How does this integrate with our existing systems, and what are the failure modes?");
  add("trust.evidence", "Evidence", "What data supports that claim?");
  add("think.strategic", "Strategic fit", "How does this fit where we're going over the next three years?");
  add("proof.pilot", "Pilot design", "What would a pilot look like, and what are the success criteria?");
  add("think.people", "People", "How does this affect the team day to day?");
  return q.sort((a, b) => b.claim.confidence.score - a.claim.confidence.score);
}

export function meetingBrief(m: Model, mp: Mindprint, aboutMe: string) {
  const concise = lean(m, "length") < 50, data = lean(m, "mode") > 55, concrete = lean(m, "level") > 55;
  const questions = predictQuestions(m);
  return {
    read: [
      `${mp.subject.name} (${mp.subject.role}, ${mp.subject.company}).`,
      m.synthesis[0] ?? "", m.synthesis[2] ?? "",
      `Overall model confidence: ${m.overall.label} (${m.overall.score}) from ${m.evidenceCount} signals.`,
    ].filter(Boolean),
    do: [concise ? "Keep it short and structured." : "Provide full context.", data ? "Anchor every claim in a number." : "Use a concrete customer story.", "Name owners and dates for next steps."],
    dont: m.friction.slice(0, 3).map((f) => `Avoid ${f.label.toLowerCase()}.`),
    leadWith: [data ? "One quantified outcome from a comparable customer." : "The shared problem, told as a short story.", concrete ? "Specific mechanics, not vision." : "The bigger picture, then the mechanics."],
    avoid: m.friction.map((f) => f.label),
    likelyQuestions: questions.slice(0, 5).map((q) => q.question),
    proof: topProof(m, 3),
    askThem: [
      `What would make ${m.priorities[0]?.label.toLowerCase() ?? "this initiative"} a clear win in six months?`,
      "What has gotten in the way of similar initiatives before?",
      "Who else needs to be comfortable before this moves forward?",
    ],
    opening: m.timing[0] ? `Acknowledge the ${m.timing[0].label.toLowerCase()} and connect it to a specific priority.` : m.priorities[0] ? `Open on ${m.priorities[0].label.toLowerCase()}, the priority their own material repeats most.` : m.attention.terms.length ? `Open with their recurring theme: ${topic(m)}.` : "Open with a specific question about the work they are doing now.",
    objections: [leansRiskManaged(m) ? "Implementation risk" : "Strategic priority", "Ownership and accountability", data ? "ROI evidence quality" : "Team alignment"],
    nextStep: m.proof.find((p) => p.key === "proof.pilot")?.strength ? "Scoped pilot with a pre-agreed success metric and named owners." : "Follow-up working session with the people who would use it.",
    aboutMe,
  };
}

// ---- Simulator ----
export interface SimControls { difficulty: number; skepticism: number; timePressure: number; brevity: number; technicalDepth: number; }
export interface SimTurn { role: "user" | "sim"; text: string; coaching?: string[]; flags?: string[] }

export function simulateReply(userText: string, m: Model, mp: Mindprint, c: SimControls, turn: number): SimTurn {
  const flags: string[] = []; const coaching: string[] = [];
  const hasNum = /\d/.test(userText); const words = userText.split(/\s+/).length;
  const data = lean(m, "mode") > 55, concise = lean(m, "length") < 50;
  const replies: string[] = [];
  if (data && !hasNum) { replies.push(c.skepticism > 60 ? "That's a claim. Where's the number?" : "Can you put a number on that?"); flags.push("no-evidence"); coaching.push("No quantified evidence — this counterpart's observed pattern favors data."); }
  if ((concise || c.brevity > 60) && words > 60) { replies.push(c.timePressure > 60 ? "I have five minutes. Bottom line?" : "Let's tighten this up — what's the headline?"); flags.push("too-long"); coaching.push(`Message was ${words} words; observed average sentence length is ${m.language.avgSentenceLength}.`); }
  if (/revolution|game.?chang|cutting.?edge|transform|AI-powered/i.test(userText) && m.friction.some((f) => f.label === "Excessive hype")) { replies.push("I've heard 'transformation' from every vendor this year. What actually changes on Monday?"); flags.push("hype"); coaching.push("Hype language triggered friction."); }
  if (/rollout|implement|week|owner|own/i.test(userText) && leansImplementationFocused(m)) { replies.push("Good — who on your side owns it when it breaks?"); coaching.push("Good cue: implementation ownership is a recurring concern."); }
  if (/\?/.test(userText)) coaching.push("Asking a question keeps discovery open — good.");
  if (c.technicalDepth > 60 && m.thinking.find((t) => t.key === "think.systems")?.strength) replies.push("Walk me through the architecture. What are the failure modes?");
  if (!replies.length) {
    const qs = predictQuestions(m);
    replies.push(qs[turn % Math.max(1, qs.length)]?.question ?? "Okay. What would you propose as a next step?");
  }
  if (c.difficulty > 70 && turn < 2) replies.push("I'm not convinced this is a priority right now.");
  return { role: "sim", text: replies.slice(0, 2).join(" "), coaching, flags };
}

export function scorecard(turns: SimTurn[], m: Model) {
  const users = turns.filter((t) => t.role === "user");
  const sims = turns.filter((t) => t.role === "sim");
  const flags = sims.flatMap((s) => s.flags ?? []);
  const n = Math.max(1, users.length);
  const withNum = users.filter((u) => /\d/.test(u.text)).length;
  const qs = users.filter((u) => /\?/.test(u.text)).length;
  const avgLen = users.reduce((s, u) => s + u.text.split(/\s+/).length, 0) / n;
  const clamp = (x: number) => Math.max(0, Math.min(100, Math.round(x)));
  return {
    clarity: clamp(100 - Math.max(0, avgLen - 35) * 1.5),
    evidenceFit: clamp((withNum / n) * 100 * (lean(m, "mode") > 55 ? 1 : 0.8) + 10),
    questionQuality: clamp((qs / n) * 100),
    friction: clamp(flags.length * 20),
    missedCues: flags.map((f) => ({ "no-evidence": "Claims made without evidence", "too-long": "Message length exceeded observed preference", hype: "Hype language used" }[f] ?? f)),
    nextMove: meetingBrief(m, { subject: { name: "", role: "", company: "", headline: "" } } as Mindprint, "").nextStep,
  };
}

export function askMindprint(q: string, mp: Mindprint) {
  const terms = (q.toLowerCase().match(/[a-z]{4,}/g) ?? []).filter((t) => !["what", "does", "they", "their", "about", "think", "with", "this", "that", "have", "how"].includes(t));
  const scored = mp.evidence.map((e) => ({ e, s: terms.reduce((s, t) => s + (e.rawExcerpt.toLowerCase().includes(t) || e.normalizedSignal.toLowerCase().includes(t) || e.category.includes(t) ? 1 : 0), 0) }))
    .filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 5);
  if (!scored.length) return { answer: "No observable evidence addresses this question. MINDPRINT will not speculate beyond the evidence base.", evidence: [] as EvidenceRecord[] };
  const labels = Array.from(new Set(scored.map((x) => x.e.normalizedSignal.toLowerCase())));
  return { answer: `Based on ${scored.length} matching evidence record(s), the observable pattern is: ${labels.slice(0, 3).join("; ")}. This is an evidence summary, not a statement of intent.`, evidence: scored.map((x) => x.e) };
}

export function bridgeStrategy(a: { mp: Mindprint; m: Model }, b: { mp: Mindprint; m: Model }): string[] {
  const out: string[] = [];
  for (const d of a.m.spectrum) {
    const other = b.m.spectrum.find((x) => x.key === d.key)!;
    const diff = d.position - other.position;
    if (Math.abs(diff) < 20) continue;
    const aSide = d.position < 50 ? d.left : d.right; const bSide = other.position < 50 ? d.left : d.right;
    out.push(`${a.mp.subject.name.split(" ")[0]} leans ${aSide.toLowerCase()}, ${b.mp.subject.name.split(" ")[0]} leans ${bSide.toLowerCase()}: agree up front on a format that includes both (${d.key === "mode" ? "lead with the story, attach the numbers" : d.key === "length" ? "one-page summary with a detailed appendix" : d.key === "stance" ? "time-boxed exploration, then a decision date" : "name the preferred style explicitly"}).`);
  }
  if (!out.length) out.push("Communication styles are broadly similar in available evidence. Focus on aligning priorities rather than format.");
  return out;
}

export function duplicateOf(name: string, url: string, all: Mindprint[]) {
  const n = name.trim().toLowerCase();
  return all.find((m) => (n && m.subject.name.toLowerCase() === n) || (url && m.subject.linkedinUrl && m.subject.linkedinUrl.replace(/\/$/, "") === url.trim().replace(/\/$/, "")));
}
