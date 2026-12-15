import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { emptyTaskSession, transitionTask, outcomeSummary, resolveIntent } from "../aetheris/intent-engine";
import { resolveWorkspaceIntent, intentPassages, workspaceContext, WORKSPACE_INTENTS } from "./intent-workspace";
import type { Mindprint, SourceDocument, EvidenceRecord } from "./types";

const passage = "We implemented a customer feedback process in order to improve project delivery.";
const source: SourceDocument = { id: "source-a", name: "Professional statement", type: "linkedin_manual", text: passage,
  date: "2026-12-01", observationType: "user_provided", reliability: .8 };
const evidence: EvidenceRecord = {
  id: "e-a", sourceId: source.id, sourceType: source.type, sourceName: source.name, date: source.date,
  rawExcerpt: passage, normalizedSignal: "Documented work", signals: ["fact.professional"], category: "execution",
  weight: 1, recencyWeight: 1, confidence: 60, sourceReliability: .8, observationType: "user_provided",
};
const sample = (sources: SourceDocument[] = [source], records: EvidenceRecord[] = [evidence]) => ({
  id: "example", subject: { name: "Example Person", role: "Director", company: "Example Co", headline: "" },
  sources, evidence: records, demo: false, snapshots: [], tags: [],
} as unknown as Mindprint);

describe("Aetheris intent routing", () => {
  it("resolves clear goals and offers contrasting choices when uncertain", () => {
    expect(resolveWorkspaceIntent("Help me prepare for a meeting")).toMatchObject({kind:"matched", intent:"meeting"});
    expect(resolveWorkspaceIntent("What makes you unique?")).toMatchObject({kind:"matched", intent:"conversation"});
    expect(resolveWorkspaceIntent("Generate a quick report")).toMatchObject({kind:"matched", intent:"report"});
    expect(resolveWorkspaceIntent("Research missing information")).toMatchObject({kind:"matched", intent:"research"});
    expect(resolveWorkspaceIntent("Explore the Golden Report business findings")).toMatchObject({kind:"matched", intent:"business"});
    expect(resolveWorkspaceIntent("Prepare for a meeting and verify evidence")).toMatchObject({kind:"choose"});
    expect(resolveWorkspaceIntent("Something else")).toMatchObject({kind:"choose"});
    expect(resolveIntent("", WORKSPACE_INTENTS).kind).toBe("choose");
  });
  it("does not route private-trait inference or hiring decisions into automatic actions", () => {
    expect(resolveWorkspaceIntent("Should I hire this person?")).toEqual({kind:"restricted"});
    expect(resolveWorkspaceIntent("Infer their medical condition")).toEqual({kind:"restricted"});
  });
  it("uses real source passages, not fabricated saved records", () => {
    const ctx = workspaceContext(sample([source], [evidence, {...evidence,id:"fake",rawExcerpt:"We invented a completely fabricated statement."}]));
    expect(ctx.findings.some(f => f.evidence.rawExcerpt === passage)).toBe(true);
    expect(ctx.findings.some(f => f.evidence.id === "fake")).toBe(false);
    expect(intentPassages(ctx.findings,"meeting","customer feedback").matchedTopic).toBe(true);
    const fallback = intentPassages(ctx.findings,"meeting","unrelatedzzzz");
    expect(fallback.matchedTopic).toBe(false);
    expect(fallback.rows.length).toBeGreaterThan(0);
    expect(workspaceContext(sample([],[])).findings).toEqual([]);
  });
});

describe("verified task outcome measurement", () => {
  it("counts action requests separately from actual user-confirmed completion", () => {
    let s = transitionTask(emptyTaskSession(), {type:"start"});
    s = transitionTask(s, {type:"action"});
    expect(s.metrics.actionRequests).toBe(1);
    expect(s.metrics.verified).toBe(0);
    expect(outcomeSummary(s.metrics).firstPassRate).toBeNull();
    s = transitionTask(s,{type:"verify",now:1000});
    expect(s.metrics.verified).toBe(1);
    expect(outcomeSummary(s.metrics).firstPassRate).toBe(100);
    expect(transitionTask(s,{type:"verify",now:1200})).toEqual(s);
  });
  it("measures revisions and correction time only when users verify the result", () => {
    let s = transitionTask(emptyTaskSession(),{type:"start"});
    s = transitionTask(s,{type:"correction",now:1000});
    s = transitionTask(s,{type:"correction",now:1200});
    s = transitionTask(s,{type:"revise"});
    expect(outcomeSummary(s.metrics).correctionSeconds).toBeNull();
    s = transitionTask(s,{type:"verify",now:6000});
    expect(s.metrics.correctionRequests).toBe(1);
    expect(outcomeSummary(s.metrics)).toEqual({firstPassRate:0,promptChurn:1,correctionSeconds:5});
  });
  it("does not count abandoned tasks as verified", () => {
    const s = transitionTask(transitionTask(emptyTaskSession(),{type:"start"}),{type:"abandon"});
    expect(s.metrics.abandoned).toBe(1);
    expect(s.metrics.verified).toBe(0);
  });
});

describe("actual profile action wiring", () => {
  it("connects every action to existing profile tools and requires explicit research/chat actions", () => {
    const route = readFileSync(new URL("../../routes/_app.mindprints.$id.tsx", import.meta.url),"utf8");
    const ui = readFileSync(new URL("../../components/mp/intent-workspace.tsx",import.meta.url),"utf8");
    const chat = readFileSync(new URL("../../components/mp/person-assistant.tsx",import.meta.url),"utf8");
    expect(route).toContain("<IntentWorkspace");
    expect(route).toContain("onAction={executeIntentAction}");
    for(const action of new Set(WORKSPACE_INTENTS.flatMap(x=>x.actions))) expect(route).toContain('case "'+action+'"');
    expect(route).toContain("void rescan(false)");
    expect(route).toContain('!window.confirm("Start the existing bounded public-source scan?');
    expect(chat).toContain("if (request) setOpen(true)");
    expect(chat).toContain("Send suggested question");
    expect(ui).toContain("transitionTask(sessionRef.current, event)");
    expect(ui).not.toContain("fetch(");
  });
});
