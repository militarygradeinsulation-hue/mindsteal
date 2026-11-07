import { describe, expect, it } from "vitest";
import { investigateBlindSpots } from "../src/lib/mindprint/blind-spot-investigation";
import type { InvestigationInput } from "../src/lib/mindprint/blind-spot-investigation";

const planFor = (overrides: Partial<InvestigationInput> = {}) => investigateBlindSpots({
  title: "Incomplete handoffs",
  summary: "Customer context disappears between sales and service teams.",
  reportEvidence: [],
  verified: false,
  hasPersonOverlap: false,
  hasPersonDecisionEvidence: false,
  hasFinancialEstimate: false,
  ...overrides,
});

describe("Golden Report blind-spot investigations", () => {
  it("requests particular records for a handoff failure", () => {
    const result = planFor();
    expect(result.focus).toMatch(/Handoffs and ownership/);
    expect(result.blindSpots.join(" ")).toMatch(/handoff|missing|context/);
    expect(result.followUp.join(" ")).toMatch(/time.stamped|handoff records/);
    expect(result.evidenceStatus.join(" ")).toMatch(/independently verified/);
  });

  it("investigates billing separately from sales and production", () => {
    const invoice = planFor({
      title: "Unbilled completed work",
      summary: "Completed deliveries have delayed invoices and missing payments.",
    });
    const production = planFor({
      title: "Rework and scrap",
      summary: "Production jobs repeat quality inspection and materials are wasted.",
    });
    expect(invoice.focus).toMatch(/Billing/);
    expect(invoice.followUp.join(" ")).toMatch(/invoice|contract|cash receipt/i);
    expect(production.focus).toMatch(/throughput/);
    expect(production.followUp.join(" ")).toMatch(/work.order|scrap/i);
    expect(invoice.blindSpots[0]).not.toBe(production.blindSpots[0]);
  });

  it("tests CRM source of truth and system causes instead of guessing", () => {
    const result = planFor({
      title: "CRM duplicate contact records",
      summary: "Contact data is inconsistent between customer management and the ERP.",
    });
    expect(result.focus).toMatch(/CRM/);
    expect(result.followUp.join(" ")).toMatch(/source.of.truth|field mapping|sync log/i);
    expect(result.blindSpots.join(" ")).toMatch(/migration|integration|reporting/i);
  });

  it("identifies uncertainty in estimates without inventing a dollar value", () => {
    const missing = planFor();
    const estimated = planFor({ hasFinancialEstimate:true, verified:true });
    expect(missing.blindSpots.join(" ")).toMatch(/volume.*frequency.*unit cost/);
    expect(estimated.blindSpots.join(" ")).toMatch(/financial estimate/);
    expect(estimated.evidenceStatus.some(x=>/not mark this issue independently verified/i.test(x))).toBe(false);
  });

  it("does not label generic PDF page text a verified finding", () => {
    const result = planFor({
      title:"Pages 1–3 source excerpts",
      summary:"A summary of the company's background and timeline.",
      isUnstructuredPdfExcerpt:true,
    });
    expect(result.focus).toMatch(/Unstructured PDF excerpt/);
    expect(result.blindSpots.join(" ")).toMatch(/testable claim/);
    expect(result.evidenceStatus.join(" ")).toMatch(/PDF/);
  });

  it("separates source caveats from actionable investigation questions", () => {
    const result = planFor({ hasPersonOverlap:true, hasPersonDecisionEvidence:false });
    expect(result.evidenceStatus.join(" ")).toMatch(/authority|involvement/);
    expect(result.blindSpots.join(" ")).toMatch(/professional statement|company workflow/);
    expect(result.blindSpots.some(x=>/does not mark this finding/i.test(x))).toBe(false);
    expect(new Set(result.blindSpots).size).toBe(result.blindSpots.length);
  });

  it("offers a cautious general diagnostic when no issue category is identifiable", () => {
    const result = planFor({ title:"Miscellaneous observation", summary:"Several statements need closer review." });
    expect(result.focus).toMatch(/First establish/);
    expect(result.blindSpots.join(" ")).toMatch(/expected process|earliest observable|disprove/);
    expect(result.followUp.join(" ")).toMatch(/affected case ID|similar successful/);
  });
});
