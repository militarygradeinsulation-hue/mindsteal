/**
 * One View links: what one selection means on the other eight instruments.
 *
 * Pure and deterministic. A focus (a hypothesis, a brain record, a year, a trait)
 * resolves to the related item on every other screen, using only saved data:
 * shared words with the cited claim, the hypothesis code a talk-track option
 * cites, the keys a Voice rule carries, and record years. Nothing is invented:
 * a screen with no related item is left out of the chain.
 */
import { lineTerms } from "./interaction-log";
import { bestHypothesis, THEMES, TRAITS } from "./omni-intents";
import type { GevLive, GevRehearsal } from "./godseye-brain";
import type { ArcLive, LabLive, PrintLive, TideLive, VoiceLive } from "./godseye-mind";

export type OmniFocus =
  | { kind: "hypothesis"; key: string }
  | { kind: "node"; id: string }
  | { kind: "year"; year: number }
  | { kind: "trait"; i: number };
export type LinkCtx = { brain: GevLive; lab: LabLive | null; print: PrintLive | null; arc: ArcLive | null; tide: TideLive | null; voice: VoiceLive | null; rehearsal: GevRehearsal | null };
export type OmniLinks = {
  labKey?: string; brainHits: string[]; printDim?: number; year?: number; tideTheme?: number;
  voiceRules: number; rehearseStep?: string;
  /** Human-readable chain, in screen order, for the thread strip. */
  chain: { screen: "lab" | "brain" | "print" | "arc" | "tide" | "voice" | "rehearse"; label: string }[];
  /** A question that asks the assistant to explain this focus. */
  ask: string;
};

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);
const overlap = (a: string, b: Set<string>) => lineTerms(a).filter(w => b.has(w)).length;

/** Brain records that share at least `min` key words with the text (best first). */
export function nodesFor(text: string, brain: GevLive, min = 2, max = 5): string[] {
  const T = new Set(lineTerms(text));
  if (!T.size) return [];
  return brain.nodes
    .filter(n => n.surf)
    .map(n => ({ id: n.id, s: overlap(n.title + " " + n.quote, T) }))
    .filter(x => x.s >= min)
    .sort((a, b) => b.s - a.s)
    .slice(0, max)
    .map(x => x.id);
}

export function resolveFocus(f: OmniFocus, c: LinkCtx): OmniLinks {
  const out: OmniLinks = { brainHits: [], voiceRules: 0, chain: [], ask: "" };
  let h: LabLive["h"][number] | undefined;
  let text = "";

  if (f.kind === "hypothesis") h = c.lab?.h.find(x => x.key === f.key);
  if (f.kind === "node") {
    const n = c.brain.nodes.find(x => x.id === f.id);
    if (!n) return out;
    out.brainHits = [n.id];
    text = n.title + " " + n.quote;
    h = bestHypothesis(text, c.lab) ?? undefined;
    if (c.arc && n.year >= c.arc.y0 && n.year <= c.arc.y1) out.year = n.year;
    out.ask = "What does this record tell me about how they think: “" + clip(n.title, 120) + "”?";
  }
  if (f.kind === "trait") {
    const d = c.print?.dims[f.i];
    if (!d) return out;
    out.printDim = f.i;
    text = d.title + " " + d.say + " " + d.l + " " + d.r;
    h = bestHypothesis(text, c.lab) ?? undefined;
    out.ask = "They lean " + (d.v < 50 ? d.l : d.r).toLowerCase() + " (" + d.title + "). How should I adjust what I say?";
  }
  if (f.kind === "year") {
    out.year = f.year;
    out.brainHits = c.brain.nodes.filter(n => n.surf && n.year === f.year).slice(0, 6).map(n => n.id);
    const recs = c.arc?.rec.filter(r => Math.floor(r.y) === f.year) ?? [];
    text = recs.map(r => r.t).join(" ");
    h = text ? bestHypothesis(text, c.lab) ?? undefined : undefined;
    out.ask = "What happened for them around " + f.year + ", and how does it shape how they work now?";
  }

  if (h) {
    out.labKey = h.key;
    text = text || h.claim + " " + h.cat;
    if (!out.brainHits.length) out.brainHits = nodesFor(h.claim, c.brain);
    out.voiceRules = (c.voice?.rules ?? []).filter(r => r.keys?.includes(h!.key)).length;
    out.rehearseStep = c.rehearsal?.seg.find(s => s.opts.some(o => o.cite.startsWith(h!.code)))?.k;
    if (!out.ask) out.ask = "Explain " + h.code + " (" + h.p + "%): “" + clip(h.claim, 160) + "”. How do I use it, and what would show it is wrong?";
  }
  const words = (h ? h.claim + " " + h.cat + " " : "") + text;
  if (out.printDim === undefined && c.print) {
    const t = TRAITS.find(([re]) => re.test(words));
    if (t && c.print.dims[t[1]]?.known) out.printDim = t[1];
  }
  if (c.tide) {
    const t = THEMES.find(([re]) => re.test(words));
    if (t) out.tideTheme = t[1];
  }

  if (h) out.chain.push({ screen: "lab", label: h.code + " · " + h.p + "% · " + clip(h.short, 44) });
  if (out.brainHits.length) out.chain.push({ screen: "brain", label: out.brainHits.length + " record" + (out.brainHits.length === 1 ? "" : "s") });
  if (out.printDim !== undefined && c.print) { const d = c.print.dims[out.printDim]; out.chain.push({ screen: "print", label: d.l + " / " + d.r }); }
  if (out.year !== undefined) out.chain.push({ screen: "arc", label: String(out.year) });
  if (out.tideTheme !== undefined && c.tide) out.chain.push({ screen: "tide", label: c.tide.th[out.tideTheme].label });
  if (out.voiceRules) out.chain.push({ screen: "voice", label: out.voiceRules + " voice rule" + (out.voiceRules === 1 ? "" : "s") });
  if (out.rehearseStep) out.chain.push({ screen: "rehearse", label: out.rehearseStep + " step" });
  return out;
}
