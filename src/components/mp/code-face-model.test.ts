import { describe, expect, it } from "vitest";
import { expressionFor, faceMotion, speechChunks, speechText } from "./code-face-model";
describe("code face presentation", () => {
  it("grounds animation in reply state, not profile attributes", () => {
    expect(expressionFor("processing","anything")).toBe("considering");
    expect(expressionFor("ready","What do you think?")).toBe("questioning");
    expect(expressionFor("speaking","First, consider the document.")).toBe("explaining");
    expect(expressionFor("idle","What do you think?")).toBe("attentive");
    expect(faceMotion(0,"idle","attentive",.4,false).mouth).toBe(0);
    expect(faceMotion(2,"speaking","neutral",.4,false).mouth).toBeGreaterThan(0);
    expect(faceMotion(2,"speaking","neutral",.4,true).mouth).toBe(0);
  });
  it("reads only plain reply content in bounded chunks", () => {
    expect(speechText("**Hello** [source](https://example.org) https://example.net")).toBe("Hello source");
    expect(speechChunks("x".repeat(550)).every(s=>s.length<=240)).toBe(true);
    expect(speechChunks("")).toEqual([]);
    expect(speechChunks("A sentence. ".repeat(500)).join(" ").length).toBeLessThanOrEqual(6000);
  });
});