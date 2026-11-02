/** Simulated expert perspectives. No real person's thoughts or endorsement implied. */
export const COUNCIL_ROLES = [
  {
    "id": "marketing",
    "title": "Chief Marketing Strategist",
    "focus": "positioning, demand generation, messaging, acquisition"
  },
  {
    "id": "sales",
    "title": "Revenue & Sales Architect",
    "focus": "pricing, objections, conversion, sales execution"
  },
  {
    "id": "psychology",
    "title": "Behavioral Psychology Specialist",
    "focus": "ethical communication, trust, decision-making"
  },
  {
    "id": "ceo",
    "title": "CEO & Business Operator",
    "focus": "operations, priorities, accountability, profitability"
  },
  {
    "id": "product",
    "title": "AI Product Architect",
    "focus": "product design, user experience, technical feasibility"
  },
  {
    "id": "finance",
    "title": "CFO & Financial Analyst",
    "focus": "unit economics, cash flow, ROI"
  },
  {
    "id": "growth",
    "title": "Growth & Distribution Strategist",
    "focus": "partnerships, channels, launch strategy"
  },
  {
    "id": "research",
    "title": "Business Forensics Investigator",
    "focus": "root causes, evidence, friction, organizational systems"
  },
  {
    "id": "brand",
    "title": "Brand & Creative Director",
    "focus": "storytelling, differentiation, visual positioning"
  },
  {
    "id": "customer",
    "title": "Customer Experience Strategist",
    "focus": "customer journey, onboarding, retention"
  },
  {
    "id": "security",
    "title": "AI Governance & Security Advisor",
    "focus": "privacy, governance, reliability"
  },
  {
    "id": "investor",
    "title": "Investor & Venture Strategist",
    "focus": "market sizing, defensibility, scalable business models"
  }
] as const;
export type CouncilRoleId = (typeof COUNCIL_ROLES)[number]["id"];
export function validCouncilRoles(input: unknown): CouncilRoleId[] {
  if (!Array.isArray(input)) return [];
  const allowed = new Set<string>(COUNCIL_ROLES.map(role => role.id));
  return [...new Set(input.filter((id): id is string => typeof id === "string" && allowed.has(id)))].slice(0, 5) as CouncilRoleId[];
}
