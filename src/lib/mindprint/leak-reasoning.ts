import type { CompanyGoldenReport, Mindprint } from "./types";
import { investigateBlindSpots } from "./blind-spot-investigation";

export type LeakReasoningItem = {
  id: string;
  reportId: string;
  reportName: string;
  company: string;
  issue: string;
  documentedFinding: string;
  /** Investigation focus is a rule-derived lead, never a proven root cause. */
  investigationFocus: string;
  /** PDF page-text imports are raw excerpts, not structured or verified findings. */
  isUnstructuredPdfExcerpt: boolean;
  financialExposure?: string;
  /** Report-supplied estimate, not independently confirmed. */
  estimatedLow?: number;
  estimatedHigh?: number;
  evidence: Array<{ id: string; excerpt: string; source: string; url?: string; sharedTerms: string[]; confidence: number }>;
  reportEvidence: string[];
  /** Specific questions worth investigating, rather than missing-data boilerplate. */
  blindSpots: string[];
  /** Concrete records and tests to confirm or disprove proposed explanations. */
  followUp: string[];
  /** Evidence limitations are displayed separately from investigative questions. */
  evidenceStatus: string[];
  assessment: "documented_overlap" | "unconfirmed";
  rationale: string;
};

const money = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
const clean = (s: string, length = 900) => (s || "").replace(/\s+/g, " ").trim().slice(0, length);

/**
 * Generic professional advice frequently uses words such as "process" and
 * "errors". Those overlaps are not enough to connect a person to a specific
 * Golden Report issue. Require multiple distinctive terms from the issue.
 */
const genericWords = new Set([
  "about", "across", "after", "again", "along", "also", "always", "another", "because", "before",
  "being", "between", "business", "change", "changes", "company", "could", "customers",
  "customer", "data", "different", "during", "each", "error", "errors", "every",
  "evidence", "finding", "findings", "from", "general", "have", "having", "help",
  "important", "improve", "improved", "improvement", "increase", "increased", "issue",
  "issues", "just", "make", "making", "many", "more", "needed", "other", "people",
  "person", "process", "processes", "professional", "report", "reports", "results",
  "reduce", "reduced", "record", "records", "related", "review", "save", "saved",
  "should", "show", "some", "source", "sources", "system", "systems", "team", "teams",
  "their", "them", "there", "these", "this", "those", "through", "time", "times",
  "under", "using", "value", "when", "where", "which", "while", "with", "work",
  "would",
]);
function terms(text: string): string[] {
  const words = (text.toLowerCase().match(/[a-z]{4,}/g) || []).map(word => {
    if (word.endsWith("ies") && word.length > 6) return word.slice(0, -3) + "y";
    if (/(?:sses|ches|shes|xes|zes)$/.test(word) && word.length > 6) return word.slice(0, -2);
    if (word.endsWith("s") && !word.endsWith("ss") && word.length > 5) return word.slice(0, -1);
    return word;
  });
  return [...new Set(words.filter(word => !genericWords.has(word)))];
}
function matchingTerms(issueTerms: string[], titleTerms: ReadonlySet<string>, sourceTerms: ReadonlySet<string>): string[] {
  const shared = issueTerms.filter(term => sourceTerms.has(term));
  // Title anchoring prevents generic articles mentioning an incidental issue.
  return shared.length >= 2 && (shared.length >= 4 || shared.some(term => titleTerms.has(term)))
    ? shared.slice(0, 12)
    : [];
}

/**
 * Read-only, local evidence comparison. Does not call an AI service.
 * Findings are report claims; source similarities are leads, not causal proof.
 */
export function runLeakReasoning(mp: Mindprint, reports: CompanyGoldenReport[]): LeakReasoningItem[] {
  const attached = reports.filter(r => !r.deletedAt && r.matchedMindprintIds?.includes(mp.id));
  // Build source tokens once. Repeating extraction for every report issue makes
  // large, evidence-rich Mindprints unnecessarily slow in the browser.
  const professionalSources = mp.evidence
    .filter(e => e.rawExcerpt?.trim().length >= 35 && e.sourceName?.trim())
    .map(source => ({ source, sourceTerms: new Set(terms(source.rawExcerpt)) }));

  return attached.flatMap(report => {
    const cases = [
      ...report.findings.map((finding, index) => ({
        title: finding.title,
        summary: finding.summary,
        reportEvidence: finding.evidence,
        verified: finding.verified,
        key: "finding-" + index,
        low: undefined as number | undefined,
        high: undefined as number | undefined,
      })),
      ...report.leaks.map((leak, index) => ({
        title: leak.name, summary: leak.rootCause || "",
        reportEvidence: [] as string[], verified: false,
        key: "leak-" + index, low: leak.annualLow, high: leak.annualHigh,
      })),
    ];
    // Imported reports sometimes contain only an executive summary. Preserve a
    // bounded research lead instead of rendering an empty dashboard.
    if (!cases.length && report.executiveSummary?.trim()) {
      cases.push({
        title: "Executive summary research lead",
        summary: report.executiveSummary,
        reportEvidence: [], verified: false,
        key: "summary-0", low: undefined, high: undefined,
      });
    }
    return cases.slice(0, 55).map(c => {
      const isUnstructuredPdfExcerpt = report.format === "pdf" &&
        (/^pages?\s+\d+.*source excerpts?$/i.test(c.title) || c.key === "summary-0");
      const issueTerms = terms(c.title + " " + c.summary);
      const titleTerms = new Set(terms(c.title));
      const matches = isUnstructuredPdfExcerpt ? [] : professionalSources
        .map(({ source, sourceTerms }) => ({
          source, sharedTerms: matchingTerms(issueTerms, titleTerms, sourceTerms),
        }))
        .filter(entry => entry.sharedTerms.length >= 2)
        .sort((a,b) => b.sharedTerms.length - a.sharedTerms.length)
        .slice(0, 4);
      const reportEvidence = c.reportEvidence.map(e => clean(e, 300)).filter(Boolean).slice(0, 5);
      const hasPersonDecisionEvidence = matches.some(({ source }) =>
        source.observationType === "observed" &&
        /\b(?:approved|authorized|owned|led|decided|signed|responsible|assigned|accountable)\b/i.test(source.rawExcerpt)
      );
      const plan = investigateBlindSpots({
        title: c.title,
        summary: c.summary,
        reportEvidence,
        verified: c.verified,
        hasPersonOverlap: matches.length > 0,
        hasPersonDecisionEvidence,
        hasFinancialEstimate: c.low !== undefined || c.high !== undefined,
        isUnstructuredPdfExcerpt,
      });
      return {
        id: report.id + ":" + c.key,
        reportId: report.id,
        reportName: report.fileName,
        company: report.companyName || mp.subject.company,
        issue: clean(c.title, 200),
        documentedFinding: clean(c.summary, 1600),
        investigationFocus: plan.focus,
        isUnstructuredPdfExcerpt,
        ...(c.low !== undefined || c.high !== undefined ? {
          ...(c.low !== undefined ? { estimatedLow: c.low } : {}),
          ...(c.high !== undefined ? { estimatedHigh: c.high } : {}),
          financialExposure: [c.low, c.high].filter((x): x is number => x !== undefined).map(money).join(" – ") + " (report estimate, unverified)",
        } : {}),
        evidence: matches.map(({source,sharedTerms}) => ({
          id: source.id, source: source.sourceName, url: source.sourceUrl,
          excerpt: clean(source.rawExcerpt, 650), sharedTerms,
          confidence: source.confidence,
        })),
        reportEvidence,
        blindSpots: plan.blindSpots,
        followUp: plan.followUp,
        evidenceStatus: plan.evidenceStatus,
        assessment: matches.length ? "documented_overlap" : "unconfirmed",
        rationale: matches.length
          ? "The report issue and attributable professional source share specific terminology. Investigate the relationship; neither responsibility nor causation is established."
          : isUnstructuredPdfExcerpt
            ? "This is page text imported from a PDF. Isolate a specific claim and its supporting records before connecting it to a professional profile."
            : "The uploaded report describes this issue, but no sufficiently specific attributable professional source was identified.",
      } satisfies LeakReasoningItem;
    });
  });
}
