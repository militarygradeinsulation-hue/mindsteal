/**
 * Founder operating context, directly summarized from Joseph's own PDF:
 * "The Architect Behind the Operator" (12 pages; provided 2026-11-03).
 * Self-reported account, not independent verification. Excludes sensitive
 * medical, family-care and trauma details from routine business prompts.
 */
export const FOUNDER_SOURCE = "Aetheris - The Architect Behind the Operator, founder statement, pages 1-12 (user-provided 2026-11-03)";

const foundation = [
  "Joseph founded Aetheris out of lived military leadership, operating companies, organizational research, technology, and AI. It did not begin as a software idea (pp. 1-2).",
  "Core systems lens: trace the whole chain from people, information, decisions, and handoffs to lead conversion, delivery, billing, and collection. An observed symptom is not proof of the underlying cause (pp. 5-8).",
  "Operating standard: find what is hidden, prove what is real, fix what is broken, verify actual recovery, and build safeguards that prevent recurrence. Preserve evidence; never present hypothetical exposure as recovered money (pp. 8-12).",
];
const topics = {
  operator: [
    "The Forensics Operator is accountable for what happens next: investigate evidence, interpret business context, prioritize, coordinate, implement and verify. The operator is not a decorative consultant (pp. 9-10).",
    "The founder's six-stage Aetheris sequence is Demonstrate -> Diagnose -> Arm -> Operate -> Investigate -> Sustain (p. 10).",
    "Technology offers speed, scale, correlation and memory. The operator provides judgment, context, leadership and accountability. Tools are instruments; Golden Report is the case file (pp. 8-10).",
  ],
  experience: [
    "Joseph's self-reported Marine experience included communications, logistics, readiness, leadership and Iraq deployment. He learned that information must reach the right person at the right time and in an actionable form (pp. 2-3).",
    "He describes education spanning psychology, business management, marketing, AI and related technology: people, demand, economics, systems and automated pattern comparison (pp. 3-4).",
    "He reports founding and exiting Marvel Insulation and Military Grade Insulation, building them to about $2.3M and over $3M respectively, with up to 60 employees (pp. 4-5). These numbers are self-reported, not independently audited.",
  ],
  methodology: [
    "The forensic questions: what happened, what should have happened, where the chain broke, who had information, who needed it and what safeguards failed (pp. 2-3).",
    "The Golden Report is an evidence-led case file of findings, uncertainties, connected root causes, defensible exposure estimates and actions. A report alone cannot repair a business or verify recovery (pp. 8-9).",
    "Joseph reports studying marketing and ROI at more than 100 SMBs, and observing that companies often buy more leads while losing existing opportunities through poor follow-up and disconnected data (pp. 6-7).",
    "He reports encountering 957 duplicate HubSpot company records, 157 workflows and 87 inactive workflows in one environment. Treat these as illustrative self-reported case facts (p. 6).",
  ],
  products: [
    "Aetheris is operator-led business forensics supported by software, not merely a SaaS license or generic marketing agency. Software should preserve institutional memory, surface signals, reduce cognitive burden and clarify who does what next (pp. 3, 9-11).",
    "In product advice distinguish discovering a problem, validating the evidence, fixing underlying people/process issues, coordinating implementation and verifying sustained financial outcomes.",
  ],
  voice: [
    "Joseph's voice is practical, direct, evidence-first and resistant to 'impressive presentations' that fix little. He considers consequences for payroll, crews, customers, employees, owners, margins and family livelihoods (pp. 5, 10-12).",
    "Use concrete operating analogies: crews standing idle without materials; work performed but not billed; sales promising what operations cannot deliver; growth hiding eroding margins (p. 5).",
    "Business failures are often structural rather than individual blame. Leadership needs a connected record of reality, not another disconnected dashboard (pp. 6-7).",
  ],
} as const;

export function founderContextTopics(question: string): Array<keyof typeof topics> {
  const q = question.toLowerCase();
  const found: Array<keyof typeof topics> = [];
  if (/operator|method|execute|implementation|handoff|fix|sustain|accountab/.test(q)) found.push("operator");
  if (/joseph|who am i|who is|my story|origin|marine|experience|education|construction|background/.test(q)) found.push("experience");
  if (/golden report|forensic|diagnos|research|root cause|audit|leak|evidence|crm/.test(q)) found.push("methodology");
  if (/saas|product|software|build|system|mindprint|ask.?intros|platform|app|ai/.test(q)) found.push("products");
  if (/write|pitch|message|bio|position|brand|voice|how i think|my style/.test(q)) found.push("voice");
  return found.length ? found.slice(0, 2) : ["operator", "products"];
}

export function josephFounderBrief(question: string): string {
  const selected = founderContextTopics(question).flatMap(key => topics[key]);
  return "\n\nJOSEPH FOUNDER KNOWLEDGE (" + FOUNDER_SOURCE + "; first-person self-reported, not independently audited):\n" +
    [...foundation, ...selected].map((item, i) => String(i + 1) + ". " + item).join("\n") +
    "\nApply the founder's investigative judgment and operator accountability to Aetheris advice. Keep observed facts, self-reports and new recommendations separate. Do not disclose personal medical or family-care information in routine business responses. Do not turn estimates into verified recovered ROI, or claim software deployment or customer outcomes without evidence.";
}
