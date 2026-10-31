import { defineTool, ToolError } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { buildModel } from "@/lib/mindprint/model";
import { claimJson, evidenced, readCallerVault } from "../vault";

export default defineTool({
  name: "get_mindprint",
  title: "Get Mindprint",
  description: "Get one person's evidence-backed behavioral hypotheses (thinking, communication, trust, proof, decision flow, watch items) with citations. Use an id from list_mindprints.",
  inputSchema: { id: z.string().min(1).max(200).describe("Mindprint id from list_mindprints.") },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ id }, ctx) => {
    const { mindprints } = await readCallerVault(ctx);
    const mp = mindprints.find((m) => m.id === id);
    if (!mp) throw new ToolError("No Mindprint with that id in your workspace. Call list_mindprints for valid ids.");
    const m = buildModel(mp);
    const result = {
      id: mp.id,
      subject: { name: mp.subject.name, role: mp.subject.role ?? "", company: mp.subject.company ?? "", headline: mp.subject.headline ?? "", linkedinUrl: mp.subject.linkedinUrl ?? null },
      note: "Hypotheses from observable professional evidence, not facts about the person. Confidence reflects evidence strength only.",
      evidenceCount: m.evidenceCount,
      evidenceConfidence: m.overall.label,
      synthesis: m.synthesis.slice(0, 6),
      thinking: m.thinking.map((d) => d.claim).filter(evidenced).slice(0, 6).map(claimJson),
      communication: m.spectrum.filter((d) => evidenced(d.claim)).map((d) => ({
        dimension: `${d.left} ↔ ${d.right}`,
        leans: d.position < 45 ? d.left : d.position > 55 ? d.right : "Balanced",
        position: Math.round(d.position),
        claim: claimJson(d.claim),
      })),
      trust: m.trust.map((d) => d.claim).filter(evidenced).slice(0, 5).map(claimJson),
      proof: m.proof.map((d) => d.claim).filter(evidenced).slice(0, 5).map(claimJson),
      leadership: m.leadership.map((d) => d.claim).filter(evidenced).slice(0, 5).map(claimJson),
      decisionFlow: m.decisionFlow.filter((s) => evidenced(s.claim)).map((s) => ({ step: s.step, claim: claimJson(s.claim!) })),
      watchItems: m.friction.filter((f) => evidenced(f.claim)).slice(0, 5).map((f) => ({ watch: f.label, why: f.why, alternative: f.alternative, claim: claimJson(f.claim) })),
      gaps: m.blindSpots.slice(0, 6),
      howToIncreaseConfidence: m.increaseConfidence.slice(0, 5),
    };
    const lines = [
      `${result.subject.name} — ${result.evidenceCount} evidence items, ${result.evidenceConfidence} evidence confidence.`,
      result.note,
      ...result.synthesis.map((s) => `• ${s}`),
      result.thinking.length ? `Thinking: ${result.thinking.map((t) => `${t.label} (${t.confidence}, ${t.evidenceCount} cites)`).join("; ")}` : "Thinking: not enough source evidence.",
      result.communication.length ? `Communication: ${result.communication.map((c) => `${c.dimension}: ${c.leans}`).join("; ")}` : "Communication: not enough source evidence.",
    ];
    return { content: [{ type: "text", text: lines.join("\n") }], structuredContent: { mindprint: result } };
  },
});
