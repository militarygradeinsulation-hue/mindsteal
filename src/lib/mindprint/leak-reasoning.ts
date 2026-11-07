import type { CompanyGoldenReport, Mindprint } from "./types";
import { sharedReportTerms } from "./person-golden-connections";

export type LeakReasoningItem = {
  id: string;
  reportId: string;
  reportName: string;
  company: string;
  issue: string;
  documentedFinding: string;
  financialExposure?: string;
  /** Financial range is supplied by the report, not inferred or verified. */
  estimatedLow?: number;
  estimatedHigh?: number;
  evidence: Array<{ id: string; excerpt: string; source: string; url?: string; sharedTerms: string[]; confidence: number }>;
  reportEvidence: string[];
  blindSpots: string[];
  followUp: string[];
  assessment: "documented_overlap" | "unconfirmed";
  rationale: string;
  personName: string;
  recordKind: "finding" | "page_excerpt" | "leak";
  reportVerified: boolean;
  reportConfidence?: number;
  pageReferences: number[];
  verificationGaps: string[];
  recommendations: string[];
};
const relevantTokens = (a: string, b: string) => sharedReportTerms(a, b).slice(0, 12);
const money = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
const clean = (s: string, length = 900) => (s || "").replace(/\s+/g," ").trim().slice(0,length);

/**
 * Deterministic evidence comparison. It does NOT infer that a person caused an
 * organizational loss, nor does it call an AI gateway or use paid credits.
 * Every overlap is tied to a literal saved quote and report finding.
 */
export function runLeakReasoning(mp: Mindprint, reports: CompanyGoldenReport[]): LeakReasoningItem[] {
  const attached = reports.filter(r => !r.deletedAt && r.matchedMindprintIds?.includes(mp.id));
  return attached.flatMap(report => {
    const cases = [
      ...report.findings.map((finding, index) => ({
        title: finding.title,
        summary: finding.summary,
        reportEvidence: finding.evidence,
        verified: finding.verified,
        confidence: finding.confidence,
        recommendations: finding.recommendations,
        key: "finding-" + index,
        low: undefined as number | undefined,
        high: undefined as number | undefined,
      })),
      ...report.leaks.map((leak, index) => ({
        title: leak.name, summary: leak.rootCause || "",
        reportEvidence: [] as string[], verified: false,
        confidence: undefined,
        recommendations: [] as string[],
        key: "leak-" + index, low: leak.annualLow, high: leak.annualHigh,
      })),
    ];
    return cases.map(c => {
      const text = [c.title, c.summary, ...c.reportEvidence].join(" ");
      const matches = mp.evidence.map(e => ({
        source: e,
        sharedTerms: relevantTokens(text, [e.rawExcerpt, e.normalizedSignal].join(" ")),
      })).filter(x => x.sharedTerms.length >= 2 && x.source.rawExcerpt.trim().length >= 30 && Boolean(x.source.sourceId && x.source.sourceName))
        .sort((a,b) => b.sharedTerms.length - a.sharedTerms.length)
        ;
      const reportEvidence = c.reportEvidence.map(e => clean(e, 2000)).filter(Boolean);
      const blindSpots: string[] = [];
      if (!matches.length) blindSpots.push("No source-attributed Mindprint passage overlaps this issue strongly enough to establish a research lead.");
      if (!reportEvidence.length) blindSpots.push("This report finding has no separate evidence quotations attached; request the original underlying records.");
      if (!c.verified) blindSpots.push("The report does not mark this finding as independently verified.");
      // Vocabulary cannot verify issue-specific ownership, even in an observed quote.
      // This comparison has no confirmed decision log or person→issue relationship.
      blindSpots.push("This person's ownership, decision involvement and timing for this specific company issue have not been verified against operational records.");
      if (c.low === undefined && c.high === undefined && report.exposureLow === undefined && report.exposureHigh === undefined) {
        blindSpots.push("No independently supported financial impact amount is attached to this finding.");
      }
      const verificationGaps = [...blindSpots];
      if (matches.length) blindSpots.push("Shared terminology is not evidence that this person made a decision or caused the company issue.");
      const followUp = [
        "Obtain the process owner, decision log, timestamped handoff records and affected-system audit trail.",
        "Compare the report's claimed cause against process metrics before and after the alleged failure.",
        "Ask what alternative explanations, missing stakeholders or unmeasured upstream dependencies could produce the same symptom.",
      ];
      return {
        id: report.id + ":" + c.key, reportId: report.id,
        personName: mp.subject.name,
        recordKind: /^Pages? \d+.*source excerpts?$/i.test(c.title) ? "page_excerpt" : c.key.startsWith("leak-") ? "leak" : "finding",
        reportVerified: c.verified,
        ...(typeof c.confidence === "number" && Number.isFinite(c.confidence) && c.confidence >= 0 && c.confidence <= 1 ? { reportConfidence: c.confidence } : {}),
        pageReferences: [...new Set([...text.matchAll(/\[Page (\d+)\]/gi)].map(m => Number(m[1])))].sort((a,b) => a-b),
        verificationGaps,
        recommendations: c.recommendations,
        reportName: report.fileName, company: report.companyName || mp.subject.company,
        issue: clean(c.title, 200), documentedFinding: clean(c.summary, 1600),
        ...(c.low !== undefined || c.high !== undefined ? { ...(c.low !== undefined ? { estimatedLow: c.low } : {}), ...(c.high !== undefined ? { estimatedHigh: c.high } : {}), financialExposure: [c.low, c.high].filter((x): x is number => x !== undefined).map(money).join(" – ") + " (report estimate, unverified)" } : {}),
        evidence: matches.map(({source,sharedTerms}) => ({
          id: source.id, source: source.sourceName, url: source.sourceUrl,
          excerpt: clean(source.rawExcerpt, 8000), sharedTerms,
          confidence: source.confidence,
        })),
        reportEvidence, blindSpots, followUp,
        assessment: matches.length ? "documented_overlap" : "unconfirmed",
        rationale: matches.length
          ? "The report issue and saved professional source passages share significant terminology. This is a documented text overlap worth investigating, not a causal attribution."
          : "The reported issue is documented in the uploaded report, but no corresponding attributable professional source passage was identified.",
      } satisfies LeakReasoningItem;
    });
  });
}
