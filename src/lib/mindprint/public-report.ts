import type { AutofillResult } from "./autofill.functions";
import type { SourceDocument, SourceType, Mindprint } from "./types";
import { extractEvidence, splitSentences } from "./extract";
import { citesExactLinkedInProfile, distinctEvidencePassages, normalizedPassage } from "./public-source-discovery";
import { buildModel } from "./model";
import { meetingBrief } from "./generators";
import { ANALYSIS_PIPELINE_STAGES } from "./analysis-pipeline";
import { researchProviderNotices } from "./public-research-notices";

export const PRICE_CENTS = 4900;
export const PREVIEW_EXPIRY_HOURS = 48;
export type PublicPreview = {
  id: string; name: string; role: string; company: string; url: string;
  sourceCount: number; evidenceCount: number; confidence: string;
  distinctPassages: number; analyzedWords: number;
  highlights: { label: string; observation: string; evidence: string; source: string; sourceUrl?: string }[];
  coverage: "not_retrieved" | "limited" | "report_ready";
  unlockEligible: boolean;
  nextStep: string;
  limitation: string; createdAt: string;
};
export function normalizeLinkedIn(value: string): string | null {
  if (!value || value.length > 500) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(value.trim()) ? value.trim() : "https://" + value.trim());
    if (!["https:", "http:"].includes(u.protocol) || !["linkedin.com", "www.linkedin.com"].includes(u.hostname.toLowerCase()) || u.username || u.password || u.port) return null;
    const m = /^\/in\/([a-z0-9][a-z0-9._-]{2,100})\/?$/i.exec(u.pathname);
    return m ? "https://www.linkedin.com/in/" + m[1].toLowerCase() : null;
  } catch { return null; }
}
/** Require attributable public material from the EXACT provided profile, not a namesake. */
export function hasMatchingLinkedInSource(url: string, result: Pick<AutofillResult,"sources">): boolean {
  const normalized = normalizeLinkedIn(url);
  return !!normalized && result.sources.some(s =>
    (normalizeLinkedIn(s.url) === normalized && s.excerpts.some(t => t.trim().length >= 20)) ||
    // Source titles are display copy and changed when automatic triage was
    // introduced. Verify the actual exact-profile link so a renamed title
    // cannot discard an otherwise attributable professional biography.
    citesExactLinkedInProfile(s.excerpts.join("\n"), normalized)
  );
}
export function escapeHtml(x: string): string {
  return x.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] || c);
}
const brief = (s: string, max=260) => (s || "").slice(0, max);
const typeFrom = (s: string): SourceType => s === "linkedin_connector" ? "linkedin_connector" : s === "linkedin_post" ? "linkedin_post" : s === "linkedin" ? "linkedin_manual" : s === "company_bio" ? "company_bio" : s === "article" ? "article" : s === "podcast_transcript" ? "podcast_transcript" : s === "video_transcript" ? "video_transcript" : s === "x_post" ? "x_post" : "website";
/** Align source intake with the maximum saved research corpus. */
export const MAX_PUBLIC_REPORT_SOURCES = 35;
export function fromEnrichment(url: string, data: AutofillResult, at: string): Mindprint {
  const sources: SourceDocument[] = (data.sources || []).filter(s => s.excerpts.some(e => e.trim().length >= 20)).slice(0, MAX_PUBLIC_REPORT_SOURCES).map((s,i) => ({
    id: "public-" + i, type: typeFrom(s.kind), name: brief(s.title || s.url, 120), url: s.url,
    date: "", // Search access time is NOT the original publication date.
    observationType: s.title.startsWith("User-provided") ? "user_provided" : "observed",
    reliability: s.kind === "linkedin_connector" ? .8 : s.kind === "linkedin_post" ? .8 : s.kind === "linkedin" ? .75 : .65,
    text: s.excerpts.filter(x => x.trim().length >= 20).slice(0, 12).join("\n\n").slice(0, 24000),
  }));
  return {
    id: "public", subject: { name: brief(data.name || "Profile holder", 120), role: brief(data.role || "Not established", 120), company: brief(data.company || "Not established", 120), headline: brief(data.headline || "Public profile", 240), linkedinUrl: url },
    goal: "Understand", depth: "Full Intelligence", sources,
    // Search previews and provider-generated professional records establish
    // facts and source identity, not first-person speech or behavioral signals.
    // Do not turn third-party summaries into attributed psychological evidence.
    evidence: extractEvidence(sources.filter(src =>
      !src.name.startsWith("Search result corroboration:") &&
      src.type !== "linkedin_connector"
    )),
    dossier: data.dossier || undefined, createdAt: at, updatedAt: at,
    demo: false, favorite: false, pinned: false, tags: [], stakeholderRole: "Unassigned", snapshots: [], crmStatus: "not_synced",
  };
}
export function createPublicReport(id: string, url: string, data: AutofillResult, at: string) {
  const mp = fromEnrichment(url, data, at);
  const m = buildModel(mp);
  const meeting = meetingBrief(m,mp,"");
  const dimensions = [
    ...m.thinking.filter(d=>d.claim.evidence.length).map(d=>({label:d.label, claim:d.claim})),
    ...m.trust.filter(d=>d.claim.evidence.length).map(d=>({label:d.label, claim:d.claim})),
    ...m.spectrum.filter(d=>d.claim.evidence.length).map(d=>({label:d.left + " / " + d.right, claim:d.claim})),
  ];
  // Evidence counts refer to *independent observed passages*, not multiple
  // model labels attached to the same sentence or mirrored search snippets.
  const evidencePassages = distinctEvidencePassages(mp.evidence.map(e => e.rawExcerpt));
  const observedPassages = distinctEvidencePassages(mp.sources.flatMap(src => splitSentences(src.text)));
  const distinctPassages = evidencePassages.length;
  const analyzedWords = mp.sources.reduce((sum,src) =>
    sum + (src.text.match(/\b[\w'-]+\b/g) ?? []).length, 0);
  const independentUrls = new Set(mp.sources.map(src => (src.url || src.id).toLowerCase())).size;
  const hasSubstantialSelfProvidedMaterial = mp.sources.some(src => {
    const words = (src.text.match(/\b[\w'-]+\b/g) ?? []).length;
    return (src.observationType === "user_provided" && words >= 170) ||
      (src.type === "linkedin_manual" && words >= 230);
  });
  // A few matching keywords are not enough for a full paid assessment.
  // A sufficiently long primary work sample OR multiple independent sources,
  // several distinct passages, and enough raw language must all be present.
  const unlockEligible = distinctPassages >= 3 && observedPassages.length >= 3 &&
    analyzedWords >= 140 && m.evidenceCount >= 3 &&
    (independentUrls >= 2 || hasSubstantialSelfProvidedMaterial);

  const strongDimensions = dimensions
    .filter(d => distinctEvidencePassages(d.claim.evidence.map(e => e.rawExcerpt)).length >= 2)
    .sort((a,b) =>
      distinctEvidencePassages(b.claim.evidence.map(e => e.rawExcerpt)).length -
      distinctEvidencePassages(a.claim.evidence.map(e => e.rawExcerpt)).length);
  const dimensionHighlights = strongDimensions.map(d => ({
    label: d.label + " language",
    observation: "Multiple distinct examples in the sampled professional material refer to this theme. Confirm the interpretation directly with the person.",
    evidence: brief(d.claim.evidence[0].rawExcerpt, 250),
    source: d.claim.evidence[0].sourceName,
    sourceUrl: d.claim.evidence[0].sourceUrl,
  }));
  // Evidence categories identify WHAT a source discusses, not a fixed trait.
  // Use meaningful, bounded labels instead of six identical "statement" cards.
  const evidenceThemes: Record<string, { label: string; subject: string }> = {
    communication: { label: "Communication evidence", subject: "how work or ideas are communicated" },
    decision: { label: "Decision-making evidence", subject: "evaluating options or making decisions" },
    trust: { label: "Credibility and trust", subject: "what builds confidence or credibility" },
    risk: { label: "Risk and uncertainty", subject: "how a professional risk or uncertainty is discussed" },
    leadership: { label: "Leadership and responsibility", subject: "leadership or shared responsibility" },
    priorities: { label: "Stated professional priorities", subject: "a stated goal or professional priority" },
    execution: { label: "Execution and results", subject: "operational work or delivery" },
    "strategic thinking": { label: "Strategic approach", subject: "long-term plans or tradeoffs" },
    "relationship style": { label: "Collaboration evidence", subject: "working with colleagues or partners" },
    language: { label: "Professional language", subject: "word choice or framing in a published sample" },
    attention: { label: "Areas of attention", subject: "the professional topics emphasized" },
    learning: { label: "Learning and improvement", subject: "training, feedback or learning" },
    "change orientation": { label: "Adaptation and change", subject: "adjusting to change" },
    "buying signals": { label: "Evaluation criteria", subject: "criteria for evaluating services or partners" },
  };
  const basicEvidenceHighlights = mp.evidence
    .filter(e => e.rawExcerpt.trim().length >= 25)
    .map(e => {
      const theme = evidenceThemes[e.category] ?? { label: "Documented professional statement", subject: "a professional work topic" };
      return {
        label: theme.label,
        observation: "This cited passage discusses " + theme.subject + ". The excerpt is evidence of what was written, not proof of a stable behavior or a measured result.",
        evidence: brief(e.rawExcerpt, 250),
        source: e.sourceName,
        sourceUrl: e.sourceUrl,
      };
    });
  const sourceExcerptHighlights = mp.sources.flatMap(src =>
    distinctEvidencePassages(splitSentences(src.text)).slice(0, 2).map(excerpt => ({
      label: "Professional source found",
      observation: "The text is attributable to the indicated source, but does not by itself establish a dependable working pattern.",
      evidence: brief(excerpt, 250),
      source: src.name,
      sourceUrl: src.url,
    })));
  // Keep the free evidence preview informative when the research actually
  // yielded several independent passages. Prefer different source documents,
  // then add distinct passages from the same source until six are shown.
  const candidates = [...dimensionHighlights, ...basicEvidenceHighlights, ...sourceExcerptHighlights];
  const keys: string[] = [];
  const usedSources = new Set<string>();
  const highlights: PublicPreview["highlights"] = [];
  for (const preferDifferentSource of [true, false]) {
    for (const candidate of candidates) {
      const key = normalizedPassage(candidate.evidence);
      if (key.length < 25) continue;
      const sourceKey = candidate.sourceUrl || candidate.source;
      if (preferDifferentSource && usedSources.has(sourceKey)) continue;
      if (keys.some(previous => previous === key ||
        (Math.min(previous.length, key.length) >= 45 &&
        (previous.includes(key) || key.includes(previous))))) continue;
      highlights.push(candidate);
      keys.push(key);
      usedSources.add(sourceKey);
      if (highlights.length >= 6) break;
    }
    if (highlights.length >= 6) break;
  }
  const coverage: PublicPreview["coverage"] =
    !mp.sources.length ? "not_retrieved" : unlockEligible ? "report_ready" : "limited";
  const retrievalNotices = researchProviderNotices(data);
  const nextStep = coverage === "not_retrieved"
    ? "We searched public results for your profile link, name and indexed posts but found no readable pages we could confidently attribute to you. Add your company or job title, or paste your About section or posts, for source-backed insights."
    : coverage === "limited"
      ? "Mindprint found " + mp.sources.length + " attributable source(s) and " + distinctPassages +
        " distinct signal-bearing passage(s). Add your About section, posts or work samples to support a more complete report."
      : "Independent professional passages support a deeper evidence-based report. Review what was found before purchasing.";
  const preview: PublicPreview = {
    id, name: mp.subject.name, role: mp.subject.role, company: mp.subject.company, url,
    sourceCount: mp.sources.length, evidenceCount: m.evidenceCount,
    distinctPassages, analyzedWords,
    confidence: m.evidenceCount ? m.overall.label : "Insufficient evidence",
    highlights, coverage, unlockEligible, nextStep: [...retrievalNotices, nextStep].join(" "),
    limitation: "Professional communication hypotheses from available public or clearly labeled user-provided text. A LinkedIn URL is not a connected account or verified identity; this is not a psychological assessment.",
    createdAt: at,
  };
  const p = (text:string) => "<p style='line-height:1.65;color:#ddd'>" + escapeHtml(text) + "</p>";
  const h = (text:string) => "<h2 style='color:#d98c56;margin-top:30px;border-bottom:1px solid #513d32;padding-bottom:8px'>" + escapeHtml(text) + "</h2>";
  const items: string[] = [
    "<div style='background:#080808;color:#fff;max-width:760px;margin:auto;padding:32px;font-family:Arial,Helvetica,sans-serif'>",
    "<div style='color:#d98c56;letter-spacing:2px'>MINDPRINT SOFTWARE BY AETHERIS</div>",
    "<h1>" + escapeHtml(mp.subject.name) + "</h1>",
    p(mp.subject.role + " · " + mp.subject.company + " · " + at.slice(0,10)),
    p("Professional communication intelligence. Based on observable material, not a validated personality test, diagnosis, or prediction of behavior."),
    h("Executive perspective"),
    ...m.synthesis.slice(0, 5).map(p),
    p("Source-backed text documents: " + mp.sources.length + " · Evidence signals: " + m.evidenceCount + " · Evidence confidence: " + preview.confidence),
    h("Observed thinking and communication"),
    ...dimensions.slice(0, 14).map(d => "<section style='padding:12px;border:1px solid #40332c;margin:12px 0'><strong>" + escapeHtml(d.label) + "</strong>" + p(d.claim.statement) + p("Evidence: " + brief(d.claim.evidence[0].rawExcerpt, 320)) + "<small style='color:#a9a09c'>" + escapeHtml(d.claim.evidence[0].sourceName) + "</small></section>"),
    h("Communication architecture"),
    ...m.spectrum.filter(d => d.claim.evidence.length > 0).map(d => p(d.left + " vs " + d.right + ": " + d.claim.statement + " (" + d.claim.confidence.label + "; " + d.claim.evidence.length + " evidence record(s)).")),
    h("Decision architecture"),
    p("The patterns below are inferences from language, not direct observations of real decisions."),
    ...m.decisionTraits.filter(d=>d.claim.evidence.length > 0).map(d => p(d.label + ": " + d.value + " · " + d.claim.evidence.length + " supporting record(s).")),
    h("Trust and proof signals"),
    ...m.trust.filter(t=>t.claim.evidence.length > 0).slice(0, 8).map(t => p(t.label + ": " + t.claim.evidence.length + " record(s) · evidence confidence " + t.claim.confidence.label)),
    ...m.proof.filter(t=>t.claim.evidence.length > 0).slice(0, 6).map(t => p("Proof format mentioned: " + t.label + " · " + t.claim.evidence.length + " record(s)")),
    h("Evidence distribution"),
    ...m.attention.categories.slice(0, 12).map(c => p(c.category + ": " + c.count + " observed evidence record(s).")),
    h("Professional background"),
    ...(mp.dossier?.summary ? [p(mp.dossier.summary)] : []),
    ...(mp.dossier?.career || []).slice(0, 8).map(c => p(c.title + " · " + c.organization + (c.years ? " · " + c.years : ""))),
    h("Evidence-cited working and decision hypotheses"),
    ...([
      ["Professional motivators", mp.dossier?.psychology?.motivators || []],
      ["Working approach", mp.dossier?.psychology?.workingStyle || []],
      ["Decision framing", mp.dossier?.psychology?.decisionStyle || []],
      ["Professional friction signals", mp.dossier?.psychology?.pressurePoints || []],
    ] as const).flatMap(([section, traits]) => traits.filter(t => t.evidence.length > 0).slice(0, 5).map(t =>
      "<section style='padding:12px;border:1px solid #40332c;margin:12px 0'>" +
      "<strong>" + escapeHtml(section + ": " + t.label) + "</strong>" +
      p("Evidence-limited interpretation: " + t.explanation) +
      [...new Set(t.evidence.slice(0,2).map(e => e.text))].map(q => p("Cited example: " + q)).join("") +
      "</section>"
    )),
    h("Triangulated professional hypotheses"),
    p("These are AI-generated hypotheses, not statistically validated probabilities. Source support is shown to help you test or reject each interpretation."),
    ...(mp.dossier?.inferences || []).filter(i => i.supporting.length > 0).slice(0, 12).map(i =>
      "<section style='padding:12px;border:1px solid #40332c;margin:12px 0'><strong>" +
      escapeHtml(i.category) + "</strong>" + p(i.claim) +
      p("Basis: " + i.basis + ". " + i.reasoning) +
      i.supporting.slice(0,2).map(q => p("Supporting quote: " + q.text)).join("") +
      (i.contradicting.length ? i.contradicting.slice(0,2).map(q => p("Conflicting quote: " + q.text)).join("") : "") +
      (i.wouldChangeIf ? p("Would change with: " + i.wouldChangeIf) : "") + "</section>"
    ),
    h("How to engage and test the interpretation"),
    ...(mp.dossier?.psychology?.howToEngage || []).slice(0, 10).map(p),
    h("Recurring vocabulary and mental frameworks"),
    p("Vocabulary: " + ((mp.dossier?.mindset?.vocabulary || []).slice(0, 14).join(", ") || "Not established")),
    ...((mp.dossier?.mindset?.mentalModels || []).slice(0, 5)).map(x => p("Possible framework: " + x)),
    h("What the available evidence cannot establish"),
    ...m.blindSpots.slice(0, 8).map(p),
    h("Questions to test these observations"),
    p("What information makes an important decision easier for you?"),
    p("Where do misunderstandings tend to happen during a team handoff?"),
    p("What would change your mind about a proposed solution?"),
    h("Conversation and meeting preparation"),
    p("These are proposed questions and framing strategies to test directly, not predictions of how this person will respond."),
    ...meeting.read.slice(0, 4).map(p),
    ...meeting.leadWith.slice(0, 3).map(x => p("Potential opening: " + x)),
    ...meeting.askThem.slice(0, 5).map(x => p("Question to ask: " + x)),
    ...meeting.proof.slice(0, 5).map(x => p("Consider bringing: " + x)),
    h("Methodology and confidence"),
    ...ANALYSIS_PIPELINE_STAGES.map((step,i) => p(String(i + 1).padStart(2,"0") + ". " + step)),
    p("Signal and confidence values describe this sampled record. They are not standardized psychological measures, verified probabilities, or a substitute for real meetings and performance evidence."),
    h("Source record"),
    ...mp.sources.map(s => p(s.name + (s.url ? " · " + s.url : "") + "\n" + brief(s.text, 580))),
    h("Research limitations"),
    ...retrievalNotices.map(p),
    p("The report identifies sampled professional language patterns, not stable personal traits. Public profiles cannot establish motives, workplace performance, mental health, purchasing behavior, or future choices. Confirm identity and ask the subject directly. Do not use the report as the sole basis for employment or other consequential decisions."),
    "<p style='font-size:12px;color:#9c8c81;margin-top:30px'>Mindprint Software by Aetheris · One-time full report · $20</p></div>"
  ];
  return { preview, html: items.join("\n") };
}
