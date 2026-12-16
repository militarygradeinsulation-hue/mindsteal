import { describe, expect, it } from "vitest";
import { mirrorRead, mirrorVals, voiceRead } from "./omni-engines";
import type { TraitLive, VoiceLive } from "./godseye-mind";

const voice: VoiceLive = { lines: [], learned: 0, rules: [
  { terms: ["$", "%", "cost"], need: 1, region: "pfc", sign: 1, think: "A number. Keep going.", w: 8, cite: "H-01", keys: ["k1"] },
  { terms: ["transform", "platform"], need: 1, region: "amyg", sign: -1, think: "Sounds like a pitch.", w: -6, cite: "H-02", keys: ["k2"] },
] };
const dim = (v: number, known = true): TraitLive => ({ l: "A", r: "B", v, known, title: "t", say: "", avoid: "", ht: "", hears: "", fix: "", yt: "", q: [], cite: "" });

describe("omni engines", () => {
  it("scores a line with the cited voice rules", () => {
    expect(voiceRead("We cut cost 18% in one quarter.", voice)).toMatchObject({ d: 8, keys: ["k1"] });
    expect(voiceRead("Our platform will transform your cost base.", voice).d).toBe(2);
    expect(voiceRead("Hello there", voice)).toMatchObject({ d: -4, keys: [] });
    expect(voiceRead("Hello there", null).d).toBe(-4);
  });
  it("places a draft on the trait axes and compares it", () => {
    const v = mirrorVals("Hope you are well! I just wanted to reach out about our platform. Would you be open to exploring options?");
    expect(v).toHaveLength(7);
    expect(v[0]).toBeGreaterThan(60);
    const r = mirrorRead("Lane 4 loses $41K a week. Can we start on the 3rd?", [dim(20), dim(30), dim(50, false), dim(80), dim(70), dim(80), dim(60)]);
    expect(r.gaps[2]).toBe(0);
    expect(r.match).toBeGreaterThanOrEqual(0);
    expect(r.order[0]).toBe(r.gaps.indexOf(Math.max(...r.gaps)));
  });
});
