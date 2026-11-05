/** Product catalog: amounts are hypotheses until checkout, fulfillment and usage enforcement are verified. */
export const MINDPRINT_PACKAGES = {
  standard: {
    id: "standard", name: "Standard Mindprint", priceCents: 4900, currency: "usd",
    accessDays: 30, questionLimit: 100,
    features: ["One evidence-based professional Mindprint", "Source references and confidence indicators", "100 report questions over 30 days", "Business decision scenario planner"],
  },
  assisted: {
    id: "assisted", name: "Assisted Intelligence", priceCents: 14900, currency: "usd",
    accessDays: 30, questionLimit: 100,
    features: ["Everything in Standard", "Human review of source quality", "One guided session applying the findings to a business decision"],
  },
} as const;
export type MindprintPackageId = keyof typeof MINDPRINT_PACKAGES;
export function isMindprintPackageId(x: unknown): x is MindprintPackageId {
  return x === "standard" || x === "assisted";
}
export function packageExpiresAt(purchasedAt: Date, id: MindprintPackageId) {
  return new Date(purchasedAt.getTime() + MINDPRINT_PACKAGES[id].accessDays * 86400_000);
}
