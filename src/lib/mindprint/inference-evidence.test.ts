import { describe, expect, it } from "vitest";
import { inferenceEvidence, supportedInference, type Inference } from "./dossier";
import { canonicalSourceUrl } from "./facts-only";

const one = { text: "Our team measures delivery performance every month before we plan improvements.", sourceUrl: "https://example.org/interview" };
const two = { text: "We compare delivery performance across multiple projects using quarterly operational metrics.", sourceUrl: "https://example.net/article" };
const claim = (patch: Partial<Inference> = {}): Inference => ({
  category: "Professional decision context", claim: "Delivery performance is measured", probability: 95,
  reasoning: "The cited text describes delivery performance measurement.", chain: [],
  supporting: [one], contradicting: [], wouldChangeIf: "", basis: "direct", ...patch,
});
describe("source-backed inference gate", () => {
  it("drops a high-probability claim with no facts", () => {
    expect(supportedInference(claim({ supporting: [] }))).toBeNull();
    expect(supportedInference(claim({ reasoning: "Could not find facts to support this claim." }))).toBeNull();
  });
  it("requires actual saved-source verification when supplied", () => {
    expect(supportedInference(claim(), () => false)).toBeNull();
    expect(supportedInference(claim(), c => c.text === one.text)).not.toBeNull();
  });
  it("requires two different documents and different passages for triangulation", () => {
    expect(supportedInference(claim({ basis: "triangulated" }))).toBeNull();
    expect(supportedInference(claim({ basis: "triangulated", supporting: [one, { ...one, sourceUrl: two.sourceUrl }] }))).toBeNull();
    expect(supportedInference(claim({ basis: "triangulated", supporting: [one, { ...two, sourceUrl: one.sourceUrl + "?utm_source=copy" }] }))).toBeNull();
    expect(supportedInference(claim({ basis: "triangulated", supporting: [one, two] }))).not.toBeNull();
  });
  it("rejects unrelated source text and generic role assumptions", () => {
    expect(supportedInference(claim({ claim: "Prefers cryptocurrency trading" }))).toBeNull();
    expect(supportedInference(claim({ individuation: 20 }))).toBeNull();
  });
  it("counts original passages rather than repeated copies", () => {
    expect(inferenceEvidence(claim({ supporting: [one, one, two] }))).toMatchObject({ passages: 2, documents: 2 });
  });
  it("does not collapse different video or article IDs to the same source", () => {
    expect(canonicalSourceUrl("https://youtube.com/watch?v=one&utm_source=test")).not.toBe(canonicalSourceUrl("https://youtube.com/watch?v=two"));
    expect(canonicalSourceUrl("https://example.org/interview?utm_source=test")).toBe(canonicalSourceUrl("https://example.org/interview"));
  });
});
