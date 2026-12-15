import { isSubstantivePassage, isIdentityBoundSource, isStructuredProfessionalRecord, professionalPassageLabel, eligibleEvidence, isAttributedSpeech, normalizedText } from "./facts-only";
import { WEAK_ATTRIBUTION } from "./identity-resolution";
// Deterministic signal extraction. Placeholder for an AI extraction service:
// same input/output contract (SourceDocument[] -> EvidenceRecord[]).

import type { EvidenceCategory, EvidenceRecord, SourceDocument, Mindprint } from "./types";
import { SCORING, recencyWeight } from "./scoring";
import { isResearchSearchPreview } from "./research-source-provenance";

interface Rule { re: RegExp; signals: string[]; category: EvidenceCategory; label: string; weight: number; }

export const RULES: Rule[] = [
  { re: /\d+(\.\d+)?\s?(%|x\b|pts|points|days|weeks|hours)|\$\d|\bmetric|\bdata\b|\bmeasur|\bbenchmark/i, signals: ["comm.data", "lang.numbers", "think.analytical", "trust.evidence"], category: "communication", label: "Uses quantified evidence to make a point", weight: 1 },
  { re: /\bstory\b|\bI remember\b|\byears ago\b|\bwhen I (was|started)\b|\bearly in my career\b/i, signals: ["comm.story", "rel.warm"], category: "communication", label: "Frames points through narrative", weight: 0.9 },
  { re: /\bwe\b|\bour team\b|\btogether\b|\bcollective|\bshared\b/i, signals: ["comm.collective", "lead.team"], category: "leadership", label: "Uses team/collective language", weight: 0.6 },
  { re: /\bI (think|believe|built|learned|decided|led)\b|\bmy (view|take)\b/i, signals: ["comm.individual"], category: "language", label: "Uses first-person framing", weight: 0.5 },
  { re: /\brisk|\bcomplian|\bguardrail|\bsafeguard|\bdownside|\bfailure mode|\buncertaint|\bexposure|\bthreat|\bstabil|\bmitigat/i, signals: ["risk.cautious", "decision.risk"], category: "risk", label: "Raises risk and downside explicitly", weight: 1 },
  { re: /\bexperiment|\bpilot\b|\btest(ed|ing)?\b|\biterat|\bprototype|\btrial\b|\bsandbox\b/i, signals: ["risk.experimental", "proof.pilot", "change.positive"], category: "change orientation", label: "Favors experiments and pilots", weight: 0.9 },
  { re: /\bcustomer|\bclient|\buser(s)?\b/i, signals: ["lead.customer", "think.outcome"], category: "priorities", label: "Centers the customer/user", weight: 0.7 },
  { re: /\bship|\bdeliver|\bexecut|\bthroughput|\bon-time|\bcycle time|\bopera(tional|tions)\b/i, signals: ["think.operational", "exec.focus", "comm.concrete"], category: "execution", label: "Emphasizes execution and delivery", weight: 1 },
  { re: /\bstrateg|\blong[- ]term|\bvision|\bthe future\b|\bnext decade/i, signals: ["think.strategic", "comm.abstract"], category: "strategic thinking", label: "Frames in long-horizon strategic terms", weight: 0.9 },
  { re: /\bsystem|\barchitect|\bintegrat|\bplatform|\binfrastructure|\blatency|\bAPI\b/i, signals: ["think.systems", "proof.technical"], category: "strategic thinking", label: "Thinks in systems and architecture", weight: 0.9 },
  { re: /\bcase stud|\bresults\b|\bROI\b|\bpayback|\bmargin|\bcost per|\bsaved\b/i, signals: ["proof.roi", "proof.case", "think.outcome", "buy.value"], category: "buying signals", label: "Responds to outcomes and ROI", weight: 1 },
  { re: /\bdemo\b|\bshow me\b|\bsee it (work|live)\b|\bhands[- ]on/i, signals: ["proof.demo"], category: "trust", label: "Prefers seeing it working", weight: 0.9 },
  { re: /\?/, signals: ["comm.exploratory", "lang.question"], category: "language", label: "Poses open questions", weight: 0.5 },
  { re: /\bmust\b|\bnon-negotiable|\bdecided\b|\bno excuses|\bplain and simple|\bperiod\b|\bthe answer is\b/i, signals: ["comm.decisive", "comm.direct"], category: "decision", label: "States positions decisively", weight: 0.9 },
  { re: /\bgrateful|\bthank|\bhonou?red|\bappreciate|\bproud of\b/i, signals: ["comm.diplomatic", "rel.warm", "trust.rapport"], category: "relationship style", label: "Expresses appreciation publicly", weight: 0.6 },
  { re: /\bhir(e|ing)\b|\bculture|\bmentor|\bcoach/i, signals: ["lead.culture", "think.people"], category: "leadership", label: "Talks about people, hiring, culture", weight: 0.8 },
  { re: /\baccountab|\bownership|\bown the outcome|\bowner\b/i, signals: ["lead.accountability", "exec.focus"], category: "leadership", label: "Stresses accountability", weight: 0.9 },
  { re: /\bautonom|\bempower|\btrust (the|my) team/i, signals: ["lead.autonomy"], category: "leadership", label: "Values team autonomy", weight: 0.8 },
  { re: /\bhype|\bbuzzword|\bsilver bullet|\bmagic\b|\bvaporware/i, signals: ["friction.hype", "trust.evidence"], category: "trust", label: "Publicly skeptical of hype", weight: 1 },
  { re: /\bsimple\b|\bclear(ly)?\b|\bplain\b|\bconcrete|\bspecific/i, signals: ["comm.concrete", "comm.concise"], category: "communication", label: "Values clarity and concreteness", weight: 0.6 },
  { re: /\blearn|\breading\b|\bbook\b|\bcurious/i, signals: ["learn.active", "think.pattern"], category: "learning", label: "Signals active learning", weight: 0.6 },
  { re: /\btransform|\breinvent|\bchange\b|\bdisrupt|\binnovat|\bevolv|\bpivot|\bshift(ing|ed)?\b/i, signals: ["change.positive", "think.conceptual"], category: "change orientation", label: "Talks about change/innovation", weight: 0.7 },
  { re: /\bpeer|\bcolleague|\breference|\brecommend|\bfellow (CFOs|COOs|leaders|operators)/i, signals: ["trust.social", "proof.peer"], category: "trust", label: "References peers and social proof", weight: 0.8 },
  { re: /\bprocess|\bplaybook|\bstandard(ize|ise)|\bchecklist|\bSOP\b/i, signals: ["think.detail", "exec.process", "comm.detailed"], category: "execution", label: "Values process and standards", weight: 0.8 },
  { re: /\bpattern|\bsignal|\btrend|\bsecond-order/i, signals: ["think.pattern", "think.conceptual"], category: "strategic thinking", label: "Looks for patterns and second-order effects", weight: 0.7 },
  { re: /\btransparen|\bopenly|\bhonest|\bcandid/i, signals: ["trust.transparency"], category: "trust", label: "Values transparency", weight: 0.8 },
  { re: /\bconsisten|\bevery (week|quarter|month)|\bdiscipline/i, signals: ["trust.consistency", "exec.process"], category: "trust", label: "Values consistency and cadence", weight: 0.7 },
  { re: /\b(\d+ years|decades?) (in|of)\b|\bexpert|\bdeep expertise|\bcraft\b/i, signals: ["trust.expertise"], category: "trust", label: "Credits deep expertise", weight: 0.8 },
  { re: /\bboard\b|\bCEO\b|\bmandate|\bapproved by/i, signals: ["trust.authority", "decision.consensus"], category: "decision", label: "References authority/approval structures", weight: 0.7 },
  { re: /\bcontext\b|\bour industry|\bin logistics|\bin healthcare|\bin robotics|\bsame (problem|boat)/i, signals: ["trust.context"], category: "trust", label: "Values shared industry context", weight: 0.7 },
  { re: /\balign|\bconsensus|\bstakeholder|\bcross-functional|\bbuy-in/i, signals: ["decision.consensus", "comm.collective"], category: "decision", label: "Seeks alignment before deciding", weight: 0.8 },
  { re: /\bfast\b|\bspeed|\bquickly|\bweeks, not months|\btime to value/i, signals: ["decision.fast", "proof.speed"], category: "decision", label: "Values speed to value", weight: 0.8 },
  { re: /\bimplement|\brollout|\badoption|\bchange management|\bmigration/i, signals: ["decision.implementation", "think.operational"], category: "decision", label: "Focuses on implementation reality", weight: 0.9 },
  { re: /\broadmap|\bsequenc|\bphase(d)?\b|\bmilestone/i, signals: ["proof.roadmap", "think.strategic"], category: "buying signals", label: "Thinks in roadmaps and phases", weight: 0.7 },
  { re: /\bhaha\b|\blol\b|😂|😅|\bjoke\b|\bconfession:/i, signals: ["lang.humor", "comm.conversational"], category: "language", label: "Uses humor", weight: 0.5 },
  { re: /\blike a\b|\bas if\b|\bnorth star\b|\bflywheel|\bmuscle\b|\bengine\b|\bcompass/i, signals: ["lang.metaphor", "comm.abstract"], category: "language", label: "Uses metaphor", weight: 0.5 },
  { re: /\bjoined\b|\bexcited to (announce|share)|\bnew role|\bstarting (as|a new)|\bstepped into/i, signals: ["timing.newrole"], category: "priorities", label: "Timing: role change", weight: 1 },
  { re: /\blaunch|\bannounc|\bunveil|\bintroducing/i, signals: ["timing.launch"], category: "priorities", label: "Timing: launch/announcement", weight: 0.8 },
  { re: /\bwe'?re hiring|\bopen roles?\b|\bjoin (us|our team)/i, signals: ["timing.hiring", "lead.culture"], category: "priorities", label: "Timing: hiring", weight: 0.8 },
  { re: /\bdear\b|\bhereby|\bpleased to\b|\bin accordance/i, signals: ["comm.formal"], category: "communication", label: "Formal register", weight: 0.5 },
  { re: /\bhonestly\b|\bhere'?s the thing|\blook,|\bgonna\b|\bkinda\b/i, signals: ["comm.conversational"], category: "communication", label: "Conversational register", weight: 0.5 },
];

export function splitSentences(text: string): string[] {
  return text.split(/\r?\n\s*\r?\n|\r?\n(?=\s*(?:#{1,6}\s|[-*]\s))/)
    .flatMap(block => block.replace(/\s+/g, " ").split(/(?<=[.!?])\s+(?=[\p{L}\p{N}"“])/u))
    .map(s => s.trim()).filter(s => s.length > 12);
}

/** Keep verbatim text spans from compiled biographies. Provider prose is often
 * lowercase, with adjacent sentences and Markdown section boundaries. */
export function structuredProfessionalPassages(text: string): string[] {
  let section = "";
  let inDescription = false;
  const passages: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const bodyLine = line.trim();
    const heading = /^(#{1,6})\s+(.+)$/.exec(bodyLine);
    if (heading) {
      if (heading[1].length <= 2) section = heading[2].toLowerCase().replace(/:$/, "");
      inDescription = false;
      continue;
    }
    if (!bodyLine) continue;
    let body = bodyLine;
    if (["employment history", "experience", "work experience", "professional experience"].includes(section)) {
      // Providers use bold labels, plain labels and multiline duty lists.
      const description = /^(?:[-*•]\s+)?(?:\*\*)?(?:description|responsibilities|duties|highlights)(?:\*\*)?:\s*(?:\*\*)?\s*/i.exec(body);
      if (description) {
        inDescription = true;
        body = body.slice(description[0].length);
      } else {
        // A different labeled field ends the description. Never turn
        // company website, contact details or provider metadata into duties.
        if (/^(?:[-*•]\s+)?(?:\*\*)?[A-Za-z][A-Za-z /&-]{1,35}(?:\*\*)?:\s*/.test(body)) {
          inDescription = false;
          continue;
        }
        if (!inDescription) continue;
        body = body.replace(/^[-*•]\s+/, "");
      }
    } else if (section !== "about" && section !== "summary") continue;
    for (const sentence of body.split(/(?<!\b[A-Za-z]\.)(?<=[.!?])(?:\s+|(?=[a-z]{2,}\s))|;\s+/i)) {
      const quote = sentence.trim();
      if (professionalPassageLabel(quote)) passages.push(quote);
    }
  }
  return [...new Set(passages)];
}

function hash(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}

/** Normalize a sentence into a stable claim key so the same fact from
 * different sources can be grouped for triangulation. Stops words, punctuation,
 * and whitespace are ignored; order of content words is preserved lightly. */
export function claimKey(text: string): string {
  const stop = new Set("the a an and or but if then so of to in on for with at by from as is are was were be been being it its this that these those i we you they he she our my your their me us them not no do does did have has had will would can could should just more most very than into about over after before also what when where which who how why all any each every one two new get got make made like really there here out up down only own same such too s t don now way thing things lot much many going want".split(" "));
  const words = text.toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !stop.has(w));
  return words.join("::") || hash(text);
}

export function extractEvidence(sources: SourceDocument[]): EvidenceRecord[] {
  const out: EvidenceRecord[] = [];
  for (const src of sources) {
    // A provider's normalized career/education record and a search-result
    // snippet are valuable factual material, but they are not direct observed
    // professional communication and must not become behavioral evidence.
    // Weak name-in-URL pages are extracted; render-time identity resolution decides if they count.
    if (!(WEAK_ATTRIBUTION.test(src.name) ? !!src.text?.trim() : isIdentityBoundSource(src)) || (src.type === "linkedin_connector" && !isStructuredProfessionalRecord(src)) ||
        isResearchSearchPreview(src) ||
        (src.type === "enrichment" && !isStructuredProfessionalRecord(src)) ||
        src.observationType === "inferred") continue;
    const structured = isStructuredProfessionalRecord(src);
    const sentences = structured ? structuredProfessionalPassages(src.text) : splitSentences(src.text);
    for (const sentence of sentences) {
      if (!isSubstantivePassage(sentence)) continue;
      const factLabel = professionalPassageLabel(sentence);
      const matched = structured ? [] : RULES.filter(r => r.re.test(sentence));
      const hits: Rule[] = matched.length ? matched : factLabel ? [{ re: /./, signals: ["fact.professional"], category: "execution", label: factLabel, weight: 0.6 }] : [];
      if (!hits.length) continue;
      const primary = hits.reduce((a, b) => (b.weight > a.weight ? b : a));
      const signals = Array.from(new Set(hits.flatMap((h) => h.signals)));
      // long sentences read as detailed; short ones as concise
      const words = sentence.split(/\s+/).length;
      if (!structured && matched.length && words >= 28) signals.push("comm.detailed");
      if (!structured && matched.length && words <= 12) signals.push("comm.concise");
      const rec = recencyWeight(src.date);
      const weight = Math.min(1.5, primary.weight + (hits.length - 1) * 0.08);
      out.push({
        id: `ev_${hash(src.id + sentence)}`,
        sourceId: src.id,
        sourceType: src.type,
        sourceName: src.name,
        sourceUrl: src.url,
        date: src.date,
        rawExcerpt: sentence,
        normalizedSignal: primary.label,
        signals,
        category: primary.category,
        weight: Number(weight.toFixed(2)),
        recencyWeight: rec,
        confidence: Math.round(Math.min(95, 35 + weight * src.reliability * rec * 45 + hits.length * 3)),
        observationType: src.observationType,
        sourceReliability: src.reliability || SCORING.sourceReliability[src.type],
        newSinceMeeting: src.addedAfterMeeting,
        claimKey: claimKey(sentence),
      });
    }
  }
  return out;
}

const STOP = new Set("the a an and or but if then so of to in on for with at by from as is are was were be been being it its this that these those i we you they he she our my your their me us them not no do does did have has had will would can could should just more most very than into about over after before also what when where which who how why all any each every one two new get got make made like really there here out up down only own same such too s t don now way thing things lot much many going want".split(" "));

export function topTerms(texts: string[], n = 12): { term: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const t of texts) {
    for (const w of t.toLowerCase().match(/[a-z][a-z-]{3,}/g) ?? []) {
      if (STOP.has(w)) continue;
      counts.set(w, (counts.get(w) ?? 0) + 1);
    }
  }
  return [...counts.entries()].filter(([, c]) => c > 1).sort((a, b) => b[1] - a[1]).slice(0, n).map(([term, count]) => ({ term, count }));
}

export function topPhrases(texts: string[], n = 6): { phrase: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const t of texts) {
    const words = (t.toLowerCase().match(/[a-z']+/g) ?? []);
    for (let i = 0; i < words.length - 2; i++) {
      const tri = words.slice(i, i + 3);
      if (STOP.has(tri[0]) || STOP.has(tri[2])) continue;
      const p = tri.join(" ");
      counts.set(p, (counts.get(p) ?? 0) + 1);
    }
  }
  return [...counts.entries()].filter(([, c]) => c > 1).sort((a, b) => b[1] - a[1]).slice(0, n).map(([phrase, count]) => ({ phrase, count }));
}

/**
 * Measure observable features of attributable writing even when no keyword
 * rule matches. Do not measure compiled biographies or third-party prose.
 * The resulting positions describe the sampled language, not personal traits.
 */
export function extractCommunicationSamples(mp: Mindprint): EvidenceRecord[] {
  const rows: EvidenceRecord[] = [];
  const seen = new Set<string>();
  for (const src of mp.sources ?? []) {
    // Notes and multi-speaker transcripts cannot safely establish authorship
    // for an unlabelled sentence. Use existing explicit evidence for those.
    if (!isAttributedSpeech(src, mp) ||
      !(src.type === "linkedin_post" || (src.type === "linkedin_manual" && src.observationType === "user_provided"))) continue;
    for (const sentence of splitSentences(src.text).slice(0, 200)) {
      const key = normalizedText(sentence);
      if (seen.has(key) || !isSubstantivePassage(sentence)) continue;
      if (/\b(?:diagnos\w*|medical|religio\w*|politic\w*|sexual|ethnic\w*|trauma|home address|phone number|personal email)\b/i.test(sentence)) continue;
      const words = sentence.split(/\s+/).length;
      const signals: string[] = [];
      if (words <= 14 && words >= 5) signals.push("comm.concise");
      else if (words >= 24) signals.push("comm.detailed");
      if (/\b(?:I|my|me)\b/i.test(sentence)) signals.push("comm.individual");
      if (/\b(?:we|our|us)\b/i.test(sentence)) signals.push("comm.collective");
      if (/\d+(?:\.\d+)?\s*(?:%|percent|hours?|days?|weeks?|months?|years?|customers?|clients?|projects?|employees?|units?)\b|\$\s*\d+|\d+(?:\.\d+)?%/i.test(sentence)) signals.push("comm.data");
      if (/\b(?:I remember|when I (?:was|started|joined)|when we (?:started|launched)|years ago|early in my career)\b/i.test(sentence)) signals.push("comm.story");
      if (/\?\s*$/.test(sentence)) signals.push("comm.exploratory");
      if (/\b(?:hereby|in accordance with|please find attached)\b/i.test(sentence)) signals.push("comm.formal");
      if (/\b(?:here's the thing|gonna|kinda|let's talk)\b/i.test(sentence)) signals.push("comm.conversational");
      if (!signals.length) continue;
      seen.add(key);
      const rec = recencyWeight(src.date);
      rows.push({ id: "sample_" + hash(src.id + sentence), sourceId: src.id, sourceType: src.type,
        sourceName: src.name, sourceUrl: src.url, date: src.date, rawExcerpt: sentence,
        normalizedSignal: "Observed language features", signals, category: "communication",
        weight: .55, recencyWeight: rec, confidence: 50, observationType: src.observationType,
        sourceReliability: src.reliability || SCORING.sourceReliability[src.type] });
    }
  }
  return rows;
}

/** Rebuild the display evidence from existing captures, including legacy scans. No provider calls. */
export function withRecoveredEvidence(mp: Mindprint): Mindprint {
  const sources = (mp.sources ?? []).filter(s => isIdentityBoundSource(s, mp));
  const records = new Map<string, EvidenceRecord>();
  for (const e of [...(mp.evidence ?? []), ...extractEvidence(sources), ...extractCommunicationSamples({ ...mp, sources })]) {
    const key = e.sourceId + ":" + normalizedText(e.rawExcerpt);
    const prev = records.get(key);
    records.set(key, prev ? { ...prev, signals: [...new Set([...prev.signals, ...e.signals])] } : e);
  }
  return { ...mp, evidence: eligibleEvidence({ ...mp, sources }, [...records.values()]) };
}
