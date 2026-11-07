/**
 * Deterministic investigation guides for saved Golden Report findings.
 * These are verification questions, not established facts, diagnoses or causal findings.
 * Rules operate on bounded report text only; no AI/credits/network calls.
 */
export type InvestigationInput = {
  title: string;
  summary: string;
  reportEvidence: string[];
  verified: boolean;
  hasPersonOverlap: boolean;
  hasPersonDecisionEvidence: boolean;
  hasFinancialEstimate: boolean;
  isUnstructuredPdfExcerpt?: boolean;
};

export type InvestigationPlan = {
  focus: string;
  blindSpots: string[];
  followUp: string[];
  evidenceStatus: string[];
};

type Lens = {
  label: string;
  signal: RegExp;
  questions: readonly [string, string];
  records: readonly [string, string];
  alternative: string;
};

const lenses: Lens[] = [
  {
    label: "Handoffs and ownership",
    signal: /handoff|hand.over|escalat|handover|missing context|lost context|transition between|transfer of work|cross.team/i,
    questions: [
      "At which handoff do required fields, approvals or context disappear, and which cases show that sequence?",
      "Do failures cluster by sending team, receiving team, shift or process stage, rather than happening everywhere?",
    ],
    records: [
      "Compare a sample of completed and failed cases using time-stamped handoff records, required fields, owner changes and escalation history.",
      "Reconstruct one failed case from initial request to final resolution across both teams; mark the first missing or conflicting handoff.",
    ],
    alternative: "Test whether upstream input quality, staffing load or synchronization delays explain the symptom better than unclear ownership.",
  },
  {
    label: "Customer and sales conversion",
    signal: /lead(s)?\b|conversion|sales|prospect|pipeline|follow.up|close rate|opportunit|customer acquisition|appointment|response time|lost deal/i,
    questions: [
      "Which funnel stage loses qualified opportunities: routing, first response, qualification, proposal, approval or close?",
      "Are apparent conversion losses caused by missing follow-ups, poor-fit leads, capacity limits or inconsistent stage definitions?",
    ],
    records: [
      "Join CRM lead IDs with source, owner, stage history, timestamps and outcomes; examine drop-off by cohort and channel.",
      "Sample lost and won opportunities and reconcile activity logs with actual customer responses, proposals and handoffs.",
    ],
    alternative: "Compare changes in lead quality, pricing, product fit and market demand before attributing losses to sales execution.",
  },
  {
    label: "CRM records and data quality",
    signal: /\bcrm\b|duplicate|record(s)?\b|data quality|mismatch|missing field|database|data sync|integration|migration|contact records|master data/i,
    questions: [
      "Which fields or objects disagree across systems, and is the defect created during entry, migration, integration or reporting?",
      "Do duplicate or incomplete records cause a demonstrable decision error, missed handoff or rework, or only inflate dashboard counts?",
    ],
    records: [
      "Compare source-of-truth and destination record IDs, merge histories, field mappings, sync logs and data-quality exceptions.",
      "Audit a representative sample of affected records through the workflow; quantify duplicates, null fields and downstream errors.",
    ],
    alternative: "Distinguish a true data defect from permission restrictions, reporting filters and differing definitions between teams.",
  },
  {
    label: "Billing, invoicing and cash collection",
    signal: /invoice|bill(ing|ed|able)|receivable|collect(ion|ions)|cash flow|payment delay|revenue leakage|unbilled|write.off|credit memo|margin erosion/i,
    questions: [
      "Which completed deliveries or approved milestones have no matching invoice, or have an invoice with the wrong amount or timing?",
      "Is the gap caused by incomplete delivery documentation, contract terms, approval delays, disputes or collection follow-through?",
    ],
    records: [
      "Reconcile completed work and delivery milestones to purchase orders, contracts, invoices, credits and cash receipts by transaction ID.",
      "Age exceptions by owner, reason, customer and date; compare the exception population with a clean control group.",
    ],
    alternative: "Separate disputed services, agreed discounts and normal billing timing from avoidable revenue leakage.",
  },
  {
    label: "Costs, rework and throughput",
    signal: /rework|waste|bottleneck|cycle time|throughput|downtime|capacity|production|manufactur|scrap|quality|defect|yield|overrun|inefficien|error rate/i,
    questions: [
      "Where in the end-to-end workflow does time or material get consumed twice, and what event initiates the rework?",
      "Does the same bottleneck persist with complete inputs, sufficient capacity and stable equipment, or only under particular conditions?",
    ],
    records: [
      "Analyze work-order timestamps, revision histories, rejection reasons, capacity/utilization and scrap or rework codes.",
      "Compare cycle times and defect rates before and after the alleged change, segmented by product, team and job complexity.",
    ],
    alternative: "Test demand variability, supplier quality, changing specifications and maintenance constraints before assigning process blame.",
  },
  {
    label: "Systems and automation",
    signal: /automat|workflow|integration|system(s)?\b|software|api\b|erp\b|outage|platform|latency|permission|sync|technology|technical debt/i,
    questions: [
      "Which trigger, rule, integration or permission differs between an expected successful run and a failed one?",
      "Is the automation truly failing, or is it processing incomplete inputs or operating under conflicting business rules?",
    ],
    records: [
      "Trace correlated transaction IDs across application audit logs, integration error queues, retries, timestamps and workflow versions.",
      "Compare expected versus actual rule configuration using a reproducible failing case and a known successful case.",
    ],
    alternative: "Test upstream data completeness and user access policies before assuming a software defect.",
  },
  {
    label: "Roles, accountability and staffing",
    signal: /staff|workforce|employee|turnover|training|role(s)?\b|responsib|approv|delegat|accountab|manager|leadership|decision rights|ownership|hiring/i,
    questions: [
      "Which decision or task has no accountable owner, conflicting approvers or a repeat reassignment cycle?",
      "Are delays better explained by role ambiguity, authority limits, training gaps or actual workload and coverage?",
    ],
    records: [
      "Reconstruct an approval/assignment trail and compare it with the documented RACI, delegation limits and escalation policy.",
      "Review queue age, coverage schedules, workload, training completion and exception-resolution history for the affected workflow.",
    ],
    alternative: "Do not infer a named person's responsibility from a job title or profile language; verify involvement against actual records.",
  },
  {
    label: "Procurement and suppliers",
    signal: /supplier|vendor|procure|purchas|sourcing|inventory|stockout|order fulfillment|lead time|shortage|contractor|purchase order/i,
    questions: [
      "Where do demand, available inventory and purchase commitments diverge, and what decision preceded the exception?",
      "Are delays concentrated in vendor performance, forecasting, approvals, specifications or internal receiving?",
    ],
    records: [
      "Link requisitions, purchase orders, receipts, supplier acknowledgments, inventory changes and exception codes by SKU and order.",
      "Compare requested versus promised versus actual lead times and unit costs across vendors and time periods.",
    ],
    alternative: "Separate external supplier constraints from internal forecast accuracy, specifications and approval lag.",
  },
  {
    label: "Customer retention and delivery",
    signal: /retention|churn|renewal|complaint|support ticket|customer service|satisfaction|delivery|fulfil|fulfill|onboard|cancel|service level/i,
    questions: [
      "At what customer lifecycle event do missed expectations, repeated contacts or abandonment first appear?",
      "Does the issue track promise-setting, actual delivery quality, support responsiveness or changes in customer fit?",
    ],
    records: [
      "Join customer cohort, contract promise, service tickets, issue resolution, renewals and cancellation reasons using dated records.",
      "Sample retained and lost accounts with comparable size and tenure; compare service events before the outcome.",
    ],
    alternative: "Check competitor movement, price changes and customer budget constraints before attributing churn to internal execution.",
  },
  {
    label: "Compliance, safety and controls",
    signal: /compliance|regulat|audit|security|privacy|fraud|control failure|safety|policy|risk|authorization|access control/i,
    questions: [
      "Which required control or approval was bypassed, ineffective or undocumented, and during which exact transaction?",
      "Is this a repeatable control-design failure or an isolated exception without material consequence?",
    ],
    records: [
      "Examine dated policies, access and approval logs, exception tickets, control tests and corrective-action evidence.",
      "Compare incidents and near misses against the expected control path, scope and applicable requirements.",
    ],
    alternative: "Distinguish an actual violation from a report hypothesis, control exception or documentation gap; obtain qualified review if required.",
  },
  {
    label: "Strategy, pricing and commercial economics",
    signal: /strateg|market|price|pricing|profit|margin|forecast|budget|roi|growth|investment|position|cost of acquisition|unit economic/i,
    questions: [
      "Which assumptions in the commercial or financial decision were not tested against realized customer behavior?",
      "Are apparent shortfalls due to volume, price, mix, service costs, timing or a change in the comparison baseline?",
    ],
    records: [
      "Reconcile forecast assumptions, approval notes, cohort performance, gross margin and actual spending by period.",
      "Run a sensitivity comparison with alternative market conditions, pricing and operating-cost assumptions.",
    ],
    alternative: "Separate one-time timing effects and market shifts from durable changes caused by management decisions.",
  },
];

const generalQuestions = [
  "What exact outcome departed from the expected process, and which dated case illustrates that difference?",
  "Where is the earliest observable divergence between a successful case and the reported failure?",
  "What would disprove the proposed cause, and which competing explanation should be checked first?",
] as const;
const generalRecords = [
  "Identify an affected case ID, date, intended owner, expected outcome and actual outcome in the original records.",
  "Compare the case with a similar successful or unaffected case and reconstruct the decisions and timestamps.",
] as const;

const unique = (values: string[]) => [...new Set(values.map(value => value.trim()).filter(Boolean))];

export function investigateBlindSpots(input: InvestigationInput): InvestigationPlan {
  const details = input.reportEvidence.join(" ").slice(0, 2000);
  const selected = lenses
    .map((lens, index) => ({
      lens,
      index,
      score: (lens.signal.test(input.title) ? 4 : 0) +
        (lens.signal.test(input.summary) ? 2 : 0) +
        (lens.signal.test(details) ? 1 : 0),
    }))
    .filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, 2);

  const isPageFragment = Boolean(input.isUnstructuredPdfExcerpt);
  const focus = isPageFragment && !selected.length
    ? "Unstructured PDF excerpt: isolate a concrete business claim before assessing causes"
    : selected.length
      ? selected.map(item => item.lens.label).join(" + ")
      : "First establish the failure, decision or outcome described by the report";

  const blindSpots = selected.length
    ? selected.flatMap(item => item.lens.questions)
    : [...generalQuestions];

  // A decisive test matters more than repeating a warning that evidence is absent.
  if (selected.length) {
    blindSpots.push(selected[0].lens.alternative);
  }

  if (!input.hasFinancialEstimate) {
    blindSpots.push("What affected volume, frequency and attributable unit cost would be needed to calculate a defensible impact?");
  } else {
    blindSpots.push("Which baseline, affected population, frequency and unit-cost assumptions support the report's financial estimate?");
  }
  if (input.hasPersonOverlap) {
    blindSpots.push("Does the cited professional statement actually address this company workflow, or only use similar words in an unrelated context?");
  }
  if (isPageFragment && !selected.length) {
    blindSpots.unshift("Which specific sentence on this PDF page is a testable claim rather than general narrative or background?");
  }

  const followUp = selected.length
    ? selected.flatMap(item => item.lens.records)
    : [...generalRecords];
  followUp.push(
    "Record who supplied each item, its event date and provenance; keep report assertions separate from operational source evidence.",
    "Compare the proposed explanation with at least one plausible alternative using the same time window and outcome measure.",
  );

  const evidenceStatus: string[] = [];
  if (isPageFragment) evidenceStatus.push("This finding is a text extract from an uploaded PDF, not a verified operational issue.");
  if (!input.reportEvidence.length) evidenceStatus.push("No separately cited company records were supplied for this issue.");
  if (!input.verified) evidenceStatus.push("The imported report does not mark this issue independently verified.");
  else evidenceStatus.push("The uploaded report marks this issue verified, but its underlying records have not been independently rechecked here.");
  if (!input.hasPersonOverlap) evidenceStatus.push("No attributable professional passage directly overlaps this issue.");
  else if (!input.hasPersonDecisionEvidence) evidenceStatus.push("Professional wording overlap does not establish the person's decision authority or involvement.");
  if (!input.hasFinancialEstimate) evidenceStatus.push("No financial exposure is established from the available amount fields.");

  return {
    focus,
    blindSpots: unique(blindSpots).slice(0, 6),
    followUp: unique(followUp).slice(0, 6),
    evidenceStatus: unique(evidenceStatus),
  };
}
