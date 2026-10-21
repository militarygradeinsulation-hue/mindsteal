// Builds the behavioral model from evidence. Every claim carries its supporting
// evidence and a confidence breakdown so the UI can always answer "Why?".

import type { EvidenceRecord, Mindprint, SourceType, EvidenceCategory } from "./types";
import { EVIDENCE_CATEGORIES } from "./types";
import { scoreClaim, type ConfidenceBreakdown, relativeStrength, clamp } from "./scoring";
import type { DossierTrait } from "./dossier";
import { extractEvidence, splitSentences, topPhrases, topTerms } from "./extract";

export interface Claim {
  key: string;
  label: string;
  statement: string;
  evidence: EvidenceRecord[];
  contradicting: EvidenceRecord[];
  confidence: ConfidenceBreakdown;
}

export interface SpectrumDim { key: string; left: string; right: string; leftKey: string; rightKey: string; position: number; claim: Claim; }
export interface RankedDim { key: string; label: string; strength: number; claim: Claim; }

const has = (e: EvidenceRecord, k: string) => e.signals.includes(k);
const pick = (ev: EvidenceRecord[], k: string) => ev.filter((e) => has(e, k));
const mass = (ev: EvidenceRecord[]) => ev.reduce((s, e) => s + e.weight * e.sourceReliability * e.recencyWeight, 0);

export function claim(ev: EvidenceRecord[], key: string, label: string, statement: string, contraKey?: string): Claim {
  const support = pick(ev, key);
  const contradicting = contraKey ? pick(ev, contraKey) : [];
  return { key, label, statement, evidence: support, contradicting, confidence: scoreClaim(support, contradicting.slice(0, Math.max(0, contradicting.length - support.length))) };
}

export const SPECTRUM_DEFS = [
  { key: "directness", left: "Direct", right: "Diplomatic", leftKey: "comm.direct", rightKey: "comm.diplomatic" },
  { key: "length", left: "Concise", right: "Detailed", leftKey: "comm.concise", rightKey: "comm.detailed" },
  { key: "register", left: "Conversational", right: "Formal", leftKey: "comm.conversational", rightKey: "comm.formal" },
  { key: "mode", left: "Story", right: "Data", leftKey: "comm.story", rightKey: "comm.data" },
  { key: "level", left: "Abstract", right: "Concrete", leftKey: "comm.abstract", rightKey: "comm.concrete" },
  { key: "stance", left: "Exploratory", right: "Decisive", leftKey: "comm.exploratory", rightKey: "comm.decisive" },
  { key: "voice", left: "Individual", right: "Collective", leftKey: "comm.individual", rightKey: "comm.collective" },
];

export const THINKING_DEFS: [string, string][] = [
  ["think.strategic", "Strategic"], ["think.operational", "Operational"], ["think.analytical", "Analytical"],
  ["think.systems", "Systems-oriented"], ["think.conceptual", "Conceptual"], ["think.people", "People-oriented"],
  ["think.outcome", "Outcome-oriented"], ["think.detail", "Detail-oriented"], ["think.pattern", "Pattern-seeking"],
];

export const TRUST_DEFS: [string, string][] = [
  ["trust.expertise", "Demonstrated expertise"], ["trust.evidence", "Evidence"], ["trust.context", "Shared context"],
  ["trust.authority", "Authority"], ["trust.social", "Social proof"], ["trust.consistency", "Consistency"],
  ["trust.transparency", "Transparency"], ["trust.rapport", "Personal rapport"],
];

export const PROOF_DEFS: [string, string][] = [
  ["proof.case", "Case study"], ["proof.roi", "ROI math"], ["proof.demo", "Live demo"], ["proof.peer", "Peer reference"],
  ["proof.technical", "Technical proof"], ["proof.roadmap", "Roadmap"], ["proof.pilot", "Pilot"], ["proof.speed", "Speed to value"],
];

export const LEADERSHIP_DEFS: [string, string][] = [
  ["lead.team", "Teams"], ["lead.accountability", "Accountability"], ["lead.autonomy", "Autonomy"],
  ["exec.focus", "Execution"], ["lang.numbers", "Metrics"], ["lead.customer", "Customers"], ["lead.culture", "Culture"],
];

export const RISK_DEFS: [string, string, string][] = [
  ["risk.cautious", "Risk", "Names risks and downside scenarios explicitly"],
  ["risk.experimental", "Experimentation", "Describes testing and piloting before scaling"],
  ["decision.implementation", "Implementation", "Talks about rollout, adoption and migration"],
  ["change.positive", "Innovation & change", "Frames change as something to pursue"],
  ["exec.process", "Process", "Refers to cadence, standards and playbooks"],
];

export interface Model {
  overall: ConfidenceBreakdown;
  evidenceCount: number;
  sourceTypes: SourceType[];
  synthesis: string[];
  spectrum: SpectrumDim[];
  thinking: RankedDim[];
  thinkingInsights: DossierTrait[];
  decisionInsights: DossierTrait[];
  trust: RankedDim[];
  proof: RankedDim[];
  leadership: RankedDim[];
  risk: { key: string; label: string; description: string; claim: Claim }[];
  decisionFlow: { step: string; claim?: Claim }[];
  decisionTraits: { label: string; value: string; claim: Claim }[];
  attention: { terms: { term: string; count: number }[]; categories: { category: EvidenceCategory; count: number }[] };
  language: LanguageMetrics;
  priorities: Claim[];
  friction: { label: string; why: string; example: string; alternative: string; claim: Claim }[];
  contradictions: { stated: string; observed: string; interpretation: string; claim: Claim }[];
  timing: Claim[];
  coverage: { category: EvidenceCategory; bySource: Partial<Record<SourceType, number>>; total: number }[];
  confidenceBySource: { source: SourceType; confidence: number; count: number }[];
  blindSpots: string[];
  increaseConfidence: string[];
  weakest: Claim[];
}

export interface LanguageMetrics {
  avgSentenceLength: number; readingComplexity: string; complexityScore: number; questionRate: number;
  firstPersonRate: number; teamRate: number; numbersRate: number; humorRate: number; metaphorRate: number;
  ctaStyle: string; recurringWords: { term: string; count: number }[]; phrases: { phrase: string; count: number }[];
  framing: string; samples: EvidenceRecord[];
}

function syllables(w: string) { return Math.max(1, (w.toLowerCase().match(/[aeiouy]+/g) ?? []).length); }

export function languageMetrics(mp: Mindprint): LanguageMetrics {
  const texts = mp.sources.filter((s) => s.observationType !== "inferred").map((s) => s.text);
  const sentences = texts.flatMap(splitSentences);
  const words = sentences.flatMap((s) => s.split(/\s+/));
  const n = Math.max(1, sentences.length);
  const avg = words.length / n;
  const syl = words.reduce((s, w) => s + syllables(w), 0) / Math.max(1, words.length);
  const flesch = clamp(206.835 - 1.015 * avg - 84.6 * syl, 0, 100);
  const rate = (re: RegExp) => Math.round((sentences.filter((s) => re.test(s)).length / n) * 100);
  const first = rate(/\b(I|my|me)\b/);
  const team = rate(/\b(we|our|us|team)\b/i);
  const numbers = rate(/\d/);
  const cta = rate(/\b(DM me|reach out|let'?s talk|comment below|join us|link in)\b/i);
  const q = rate(/\?/);
  const framing = numbers > 30 ? "Evidence-first: claims are usually anchored to a number or result" :
    team > first ? "Collective: outcomes are framed as team achievements" :
    q > 20 ? "Inquiry-led: posts open with or pivot on questions" : "Narrative: points are made through experience";
  return {
    avgSentenceLength: Number(avg.toFixed(1)),
    complexityScore: Math.round(100 - flesch),
    readingComplexity: flesch > 60 ? "Plain" : flesch > 40 ? "Professional" : "Dense / technical",
    questionRate: q, firstPersonRate: first, teamRate: team, numbersRate: numbers,
    humorRate: rate(/\b(haha|lol|joke|confession)\b|😂|😅/i), metaphorRate: rate(/\b(like a|north star|flywheel|muscle|engine|compass)\b/i),
    ctaStyle: cta > 10 ? "Explicit invitations to engage" : q > 15 ? "Soft CTA via questions" : "Rarely asks for action publicly",
    recurringWords: topTerms(texts, 14), phrases: topPhrases(texts, 6), framing,
    samples: mp.evidence.filter((e) => e.observationType === "observed").slice(0, 4),
  };
}

function ranked(ev: EvidenceRecord[], defs: [string, string][]): RankedDim[] {
  const m = Object.fromEntries(defs.map(([k]) => [k, mass(pick(ev, k))]));
  const rel = relativeStrength(m);
  return defs.map(([k, label]) => ({ key: k, label, strength: rel[k] ?? 0, claim: claim(ev, k, label, `${label} signals appear in ${pick(ev, k).length} evidence records.`) }))
    .sort((a, b) => b.strength - a.strength);
}

const STATED: { re: RegExp; stated: string; expect: string; opposite: string; oppLabel: string }[] = [
  { re: /innovat|disrupt|reinvent/i, stated: "Describes self as innovation-driven", expect: "change.positive", opposite: "exec.focus", oppLabel: "execution and delivery" },
  { re: /people|human|culture/i, stated: "Identifies as people-first", expect: "think.people", opposite: "comm.data", oppLabel: "metrics and data" },
  { re: /vision|future|strateg/i, stated: "Positions as a strategist", expect: "think.strategic", opposite: "think.operational", oppLabel: "operational detail" },
  { re: /data|analytic|evidence/i, stated: "Positions as data-driven", expect: "comm.data", opposite: "comm.story", oppLabel: "personal narrative" },
  { re: /builder|operator|execution/i, stated: "Positions as an operator", expect: "exec.focus", opposite: "think.strategic", oppLabel: "long-horizon strategy" },
];

export function buildModel(mp: Mindprint): Model {
  // Rebuild legacy scans from their saved source text without mutating the vault.
  // Merge by source + excerpt so an existing record is never counted twice.
  const records = new Map<string, EvidenceRecord>();
  for (const e of [...mp.evidence, ...extractEvidence(mp.sources.filter((s) => s.observationType !== "inferred" && s.type !== "enrichment"))]) {
    const key = `${e.sourceId}:${e.rawExcerpt.trim()}`;
    const previous = records.get(key);
    records.set(key, previous ? { ...previous, signals: Array.from(new Set([...previous.signals, ...e.signals])) } : e);
  }
  const ev = [...records.values()];
  // Dossier interpretations stay separate from observed keyword signals.
  // Only expose interpretations with a usable source citation.
  const citedTraits = (items: DossierTrait[] = []) => items.flatMap((t) => {
    const evidence = (t.evidence ?? []).filter((e) => {
      try { return e.text.trim().length > 12 && ["http:", "https:"].includes(new URL(e.sourceUrl).protocol); }
      catch { return false; }
    });
    return evidence.length && t.label.trim() && Number.isFinite(t.confidence)
      ? [{ ...t, confidence: clamp(t.confidence, 0, 90), evidence }] : [];
  });
  const thinkingInsights = citedTraits(mp.dossier?.psychology?.workingStyle);
  const decisionInsights = citedTraits(mp.dossier?.psychology?.decisionStyle);
  const overall = scoreClaim(ev);
  // Overall confidence is tempered by breadth: few source types can't reach Very Strong.
  const types = Array.from(new Set(ev.map((e) => e.sourceType)));
  overall.score = clamp(Math.round(overall.score * Math.min(0.9, 0.5 + types.length * 0.08)));
  overall.label = overall.score >= 80 ? "Very Strong" : overall.score >= 62 ? "Strong" : overall.score >= 40 ? "Moderate" : "Emerging";

  const spectrum: SpectrumDim[] = SPECTRUM_DEFS.map((d) => {
    const L = pick(ev, d.leftKey), R = pick(ev, d.rightKey);
    const lm = mass(L), rm = mass(R);
    const position = lm + rm === 0 ? 50 : Math.round((rm / (lm + rm)) * 100);
    const leaning = position < 45 ? d.left : position > 55 ? d.right : "Balanced";
    const support = position < 50 ? L : R;
    const contra = position < 50 ? R : L;
    return { ...d, position, claim: {
      key: d.key, label: `${d.left} ↔ ${d.right}`,
      statement: leaning === "Balanced" ? `No clear lean between ${d.left.toLowerCase()} and ${d.right.toLowerCase()} in available evidence.` : `Leans ${leaning.toLowerCase()} (${support.length} supporting vs ${contra.length} opposing records).`,
      evidence: support, contradicting: contra, confidence: scoreClaim(support, contra.slice(0, Math.floor(contra.length / 2))),
    } };
  });

  const thinking = ranked(ev, THINKING_DEFS);
  const trust = ranked(ev, TRUST_DEFS);
  const proof = ranked(ev, PROOF_DEFS);
  const leadership = ranked(ev, LEADERSHIP_DEFS);
  const risk = RISK_DEFS.map(([k, label, description]) => ({ key: k, label, description, claim: claim(ev, k, label, description) }));

  const stepDefs: [string, string][] = [
    ["Evidence", "trust.evidence"], ["Business Impact", "think.outcome"], ["Risk Evaluation", "risk.cautious"],
    ["Practicality", "decision.implementation"], ["Alignment", "decision.consensus"], ["Strategic Fit", "think.strategic"], ["Pilot", "proof.pilot"],
  ];
  const steps = stepDefs.map(([step, k]) => ({ step, claim: claim(ev, k, step, `${step} appears as a recurring decision consideration.`) }))
    .filter((s) => s.claim.evidence.length > 0)
    .sort((a, b) => mass(b.claim.evidence) - mass(a.claim.evidence)).slice(0, 4);
  const decisionFlow = [{ step: "Problem Recognition" }, ...steps, { step: "Decision" }];

  const fast = pick(ev, "decision.fast").length, cons = pick(ev, "decision.consensus").length;
  const proofN = pick(ev, "trust.evidence").length + pick(ev, "proof.roi").length;
  const caut = pick(ev, "risk.cautious").length, exp = pick(ev, "risk.experimental").length;
  const decisionTraits = [
    { label: "Decision speed", value: fast > cons ? "Leans fast" : cons > fast ? "Deliberate" : "Unclear", claim: claim(ev, fast >= cons ? "decision.fast" : "decision.consensus", "Decision speed", "Speed vs alignment signals") },
    { label: "Information threshold", value: proofN > 6 ? "High" : proofN > 2 ? "Moderate" : "Low / unclear", claim: claim(ev, "trust.evidence", "Information threshold", "Volume of evidence-seeking language") },
    { label: "Risk posture", value: caut + exp === 0 ? "Not observed" : caut > exp * 1.5 ? "Cautious" : exp > caut * 1.5 ? "Experimental" : "Mixed signals", claim: claim(ev, caut >= exp ? "risk.cautious" : "risk.experimental", "Risk posture", "Risk vs experimentation language") },
    { label: "Need for proof", value: proofN > 6 ? "High" : "Moderate", claim: claim(ev, "proof.roi", "Need for proof", "ROI and results references") },
    { label: "Need for consensus", value: cons > 4 ? "High" : cons > 1 ? "Moderate" : "Low / unclear", claim: claim(ev, "decision.consensus", "Need for consensus", "Alignment and stakeholder language") },
    { label: "Implementation concern", value: pick(ev, "decision.implementation").length > 3 ? "High" : "Moderate / unclear", claim: claim(ev, "decision.implementation", "Implementation concern", "Rollout and adoption references") },
  ];

  for (const trait of decisionTraits) {
    if (!trait.claim.evidence.length) trait.value = "Not observed";
  }

  const catCounts = EVIDENCE_CATEGORIES.map((c) => ({ category: c, count: ev.filter((e) => e.category === c).length })).filter((c) => c.count).sort((a, b) => b.count - a.count);
  const language = languageMetrics({ ...mp, evidence: ev });

  const priorityDefs: [string, string, string, string?][] = [
    ["exec.focus", "Operational execution", "Reliable delivery appears to be a leading professional priority.", "think.conceptual"],
    ["think.outcome", "Measurable outcomes", "Tends to judge initiatives by measurable business results.", "comm.story"],
    ["risk.cautious", "Risk control", "Appears to prioritize reducing downside before scaling.", "risk.experimental"],
    ["lead.culture", "Team and talent", "Hiring and team development recur as priorities.", undefined],
    ["think.strategic", "Long-horizon positioning", "Frequently frames work in multi-year strategic terms.", "think.operational"],
    ["risk.experimental", "Experimentation", "Appears to value testing before committing.", "risk.cautious"],
    ["think.systems", "Systems and architecture", "Architecture and integration quality recur as priorities.", undefined],
    ["lead.customer", "Customer impact", "Customer outcomes are a repeated reference point.", undefined],
  ];
  const priorities = priorityDefs.map(([k, l, s, c]) => claim(ev, k, l, s, c)).filter((c) => c.evidence.length >= 2)
    .sort((a, b) => b.confidence.score - a.confidence.score).slice(0, 5);

  const byKey = Object.fromEntries(spectrum.map((s) => [s.key, s]));
  const friction: Model["friction"] = [];
  const addFriction = (label: string, why: string, example: string, alternative: string, c: Claim) => { if (c.evidence.length) friction.push({ label, why, example, alternative, claim: c }); };
  if (byKey.length.position < 45) addFriction("Too much detail", "Sampled communication favors brevity.", "A long, unstructured opening", "Lead with one point and a short supporting example.", byKey.length.claim);
  if (byKey.length.position > 55) addFriction("Not enough detail", "Sampled communication favors detail.", "A one-line pitch with no context", "Include the mechanism, constraints and a concrete example.", byKey.length.claim);
  if (byKey.mode.position > 55) addFriction("Unsupported claims", "Sampled points often use numbers.", "‘This will transform results’", "Attach a measured result and its source.", byKey.mode.claim);
  if (byKey.level.position > 55) addFriction("Too much abstraction", "Sampled language favors specifics.", "‘We unlock synergies’", "Name the task, owner and expected outcome.", byKey.level.claim);
  if (byKey.stance.position > 55) addFriction("Slow pacing", "Sampled positions are stated decisively.", "Several open-ended calls without a proposal", "Offer a clear next step and decision point.", byKey.stance.claim);
  if (byKey.voice.position > 60 || byKey.directness.position > 55) addFriction("Excessive pressure", "Sampled language emphasizes collaboration.", "‘Sign today or miss out’", "Ask who else should weigh in and what proof would help.", byKey.voice.position > 60 ? byKey.voice.claim : byKey.directness.claim);
  const hype = claim(ev, "friction.hype", "Excessive hype", "Has publicly criticized hype or buzzwords.");
  if (hype.evidence.length) addFriction("Excessive hype", "Public language mentions hype or buzzwords; context should be checked in the source.", "‘Revolutionary, game-changing solution’", "Describe what it does and show the evidence.", hype);
  if (byKey.mode.position < 45) addFriction("Data without narrative", "Sampled points often use stories.", "A slide of metrics without context", "Frame the numbers with a real-world example.", byKey.mode.claim);
  if (byKey.register.position > 55) addFriction("Overly casual tone", "Sampled writing uses formal language.", "An opening full of slang", "Use precise, respectful phrasing.", byKey.register.claim);
  if (byKey.register.position < 45) addFriction("Stiff language", "Sampled writing uses conversational language.", "A boilerplate corporate introduction", "Write plainly and get to the point.", byKey.register.claim);

  const contradictions: Model["contradictions"] = [];
  const statedText = `${mp.subject.headline} ${mp.sources.filter((s) => s.type === "company_bio" || s.type === "profile_export" || s.type === "linkedin_manual").map((s) => s.text.slice(0, 400)).join(" ")}`;
  for (const s of STATED) {
    if (!s.re.test(mp.subject.headline) && !s.re.test(statedText.slice(0, 300))) continue;
    const exp = pick(ev, s.expect), opp = pick(ev, s.opposite);
    const total = exp.length + opp.length;
    if (total < 3) continue;
    const share = Math.round((opp.length / total) * 100);
    if (share >= 60) {
      contradictions.push({
        stated: s.stated,
        observed: `${share}% of sampled matching content emphasizes ${s.oppLabel}.`,
        interpretation: `Potential tension. Possible interpretation: the stated identity may describe aspiration or role mandate, while public content reflects current day-to-day focus. Treat as a question to explore, not a conclusion.`,
        claim: { key: `contra.${s.expect}`, label: s.stated, statement: "Stated identity vs observed emphasis", evidence: opp, contradicting: exp, confidence: scoreClaim(opp, exp) },
      });
    }
  }

  const timing = [
    claim(ev, "timing.newrole", "New role", "Recent role change visible in public content."),
    claim(ev, "timing.launch", "Launch / announcement", "Recent launch or public initiative."),
    claim(ev, "timing.hiring", "Hiring", "Publicly hiring or building the team."),
  ].filter((c) => c.evidence.length);

  const allTypes = Array.from(new Set(mp.sources.map((s) => s.type)));
  const coverage = EVIDENCE_CATEGORIES.map((c) => {
    const bySource: Partial<Record<SourceType, number>> = {};
    for (const e of ev.filter((x) => x.category === c)) bySource[e.sourceType] = (bySource[e.sourceType] ?? 0) + 1;
    return { category: c, bySource, total: Object.values(bySource).reduce((a, b) => a + (b ?? 0), 0) };
  });
  const confidenceBySource = allTypes.map((t) => {
    const recs = ev.filter((e) => e.sourceType === t);
    return { source: t, count: recs.length, confidence: scoreClaim(recs).score };
  });

  const blindSpots = [
    "Private conversations, internal documents and off-platform behavior are not observable.",
    "Public content may be edited, ghostwritten or shaped by company communications policy.",
    "How this person behaves under pressure in live meetings cannot be observed from posts.",
    "Actual decision authority, budget ownership and internal politics are not inferred.",
  ];
  if (!allTypes.some((t) => t.includes("transcript"))) blindSpots.push("No spoken-language source (podcast, video, meeting) — written tone may differ from spoken tone.");
  if (ev.length < 25) blindSpots.push(`Only ${ev.length} evidence signals — most claims remain emerging.`);
  if (allTypes.length < 3) blindSpots.push(`Only ${allTypes.length} source type(s) — cross-source agreement cannot be checked.`);

  const increaseConfidence: string[] = [];
  if (!allTypes.some((t) => t.includes("transcript"))) increaseConfidence.push("Add a podcast, video or meeting transcript to observe spoken communication.");
  if (!allTypes.includes("company_bio") && !allTypes.includes("website")) increaseConfidence.push("Add a company bio or website page to compare stated identity with observed content.");
  if (!allTypes.includes("article")) increaseConfidence.push("Add a long-form article or interview to observe reasoning depth.");
  if (ev.length < 40) increaseConfidence.push("Paste 10+ recent posts or comments to increase signal repetition.");
  if (!ev.some((e) => e.recencyWeight > 0.8)) increaseConfidence.push("Add content from the last 90 days — current evidence is aging.");
  if (!increaseConfidence.length) increaseConfidence.push("Evidence base is broad. After your next meeting, add the transcript to validate hypotheses.");

  const allClaims = [...spectrum.map((s) => s.claim), ...thinking.slice(0, 4).map((t) => t.claim), ...priorities];
  const weakest = allClaims.filter((c) => c.evidence.length > 0).sort((a, b) => a.confidence.score - b.confidence.score).slice(0, 5);

  const lead = (i: number) => spectrum[i];
  const lean = (d: SpectrumDim) => (!d.claim.evidence.length ? "not yet observed" : d.position < 45 ? d.left.toLowerCase() : d.position > 55 ? d.right.toLowerCase() : "mixed");
  const synthesis = ev.length === 0 ? [
    "No observable evidence has been ingested yet, so no behavioral model can be generated.",
    "MINDPRINT does not fabricate profile content. Add pasted posts, a profile export or public sources to begin.",
  ] : [
    `In the available communication samples, ${mp.subject.name} appears ${lean(lead(1))} in length and ${lean(lead(3))} in presentation. Directness is ${lean(lead(0))}.`,
    thinking.some((t) => t.claim.evidence.length) ? `The strongest thinking signals are ${thinking.filter((t) => t.claim.evidence.length).slice(0, 2).map((t) => t.label.toLowerCase()).join(" and ")}, based on observable language rather than self-description.` : "Thinking signals are not yet supported. Add writing or an interview transcript.",
    decisionFlow.length > 2 ? `Decisions appear to move through ${decisionFlow.slice(1, -1).map((s) => s.step.toLowerCase()).join(", then ")}.` : "Decision sequence is not yet clear from available evidence.",
    `Trust appears to be earned mainly through ${trust.slice(0, 2).map((t) => t.label.toLowerCase()).join(" and ")}.`,
    priorities[0] ? `The most consistent priority signal is ${priorities[0].label.toLowerCase()} (${priorities[0].confidence.label.toLowerCase()} confidence).` : "Priority signals are still emerging.",
    `This is a hypothesis built from ${ev.length} signals across ${types.length} source type(s) — not a statement of who they are.`,
  ];

  return {
    overall, evidenceCount: ev.length, sourceTypes: types, synthesis, spectrum, thinking, trust, proof, leadership, risk,
    thinkingInsights, decisionInsights, decisionFlow, decisionTraits, attention: { terms: language.recurringWords, categories: catCounts }, language,
    priorities, friction, contradictions, timing, coverage, confidenceBySource, blindSpots, increaseConfidence, weakest,
  };
}

export function snapshotOf(mp: Mindprint, m: Model) {
  return {
    headline: mp.subject.headline, role: mp.subject.role, company: mp.subject.company,
    topics: m.attention.terms.slice(0, 8).map((t) => t.term), overall: m.overall.score, evidenceCount: m.evidenceCount,
    spectrum: Object.fromEntries(m.spectrum.map((s) => [s.key, s.position])),
    language: <Record<string, number>>{ numbersRate: m.language.numbersRate, questionRate: m.language.questionRate, teamRate: m.language.teamRate, avgSentenceLength: m.language.avgSentenceLength },
  };
}

