import { describe, expect, it } from "vitest";
import { normalizeDossierResponse, readDossierResponse } from "./dossier-response.server";

const facts = { education: [{ school: "Example University", detail: "MSc", years: "2015", source: 0 }], career: [{ organization: "Example Company", title: "Director", years: "2020 - Present", source: 0 }] };
const completed = { status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(facts) }] }] };
const sse = (events: unknown[], finalNewline = true) => new Response(events.map(event => "data: " + JSON.stringify(event)).join("\n\n") + (finalNewline ? "\n\n" : ""), { headers: { "Content-Type": "text/event-stream" } });

describe("dossier response transport", () => {
  it("reads a final completed response without delta events or a final newline", async () => {
    expect(await readDossierResponse(sse([{ type: "response.completed", response: completed }], false))).toEqual(facts);
  });
  it("uses output_text.done as the complete value without appending duplicate deltas", async () => {
    expect(await readDossierResponse(sse([
      { type: "response.output_text.delta", delta: '{"education":' },
      { type: "response.output_text.done", text: JSON.stringify(facts) },
    ], false))).toEqual(facts);
  });
  it("reads a completed nonstream JSON Responses body", async () => {
    expect(await readDossierResponse(new Response(JSON.stringify(completed), { headers: { "Content-Type": "application/json" } }))).toEqual(facts);
  });
  it("flushes UTF8 and the final SSE frame across arbitrary byte chunks", async () => {
    const value = { ...facts, name: "José Example" };
    const bytes = new TextEncoder().encode("data: " + JSON.stringify({ type: "response.output_text.delta", delta: JSON.stringify(value) }));
    const stream = new ReadableStream<Uint8Array>({ start(controller) {
      for (let i = 0; i < bytes.length; i += 7) controller.enqueue(bytes.slice(i, i + 7));
      controller.close();
    } });
    expect(await readDossierResponse(new Response(stream, { headers: { "Content-Type": "text/event-stream" } }))).toEqual(value);
  });
  it.each(["response.incomplete", "response.failed", "response.refusal.delta"])("rejects %s instead of presenting incomplete synthesis as complete", async type => {
    await expect(readDossierResponse(sse([{ type: "response.output_text.delta", delta: JSON.stringify(facts) }, { type }]))).rejects.toThrow();
  });
});

describe("independent dossier section normalization", () => {
  it("retains supported professional facts when psychology and MBTI are malformed or omitted", () => {
    const result = normalizeDossierResponse({ ...facts, businesses: null, psychology: { workingStyle: "bad field", motivators: [{ label: "Bad evidence", evidence: null }] }, mbti: null, posts: [null, 3], sources: null }, 1);
    expect(result.education).toEqual(facts.education);
    expect(result.career).toEqual(facts.career);
    expect(result.businesses).toEqual([]);
    expect(result.mbti.letters).toEqual([]);
    expect(result.psychology.workingStyle).toEqual([]);
    expect(result.psychology.motivators[0].evidence).toEqual([]);
    expect(result.posts).toEqual([]);
  });
  it("drops invalid source indices without dropping other correctly sourced rows", () => {
    const result = normalizeDossierResponse({ ...facts, education: [...facts.education, { school: "Wrong school", source: 5 }, { school: "No citation", source: null }] }, 1);
    expect(result.education).toEqual(facts.education);
    expect(result.career).toEqual(facts.career);
  });
});
