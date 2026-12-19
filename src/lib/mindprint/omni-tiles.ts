/**
 * One View tile data: the three headline readouts and the cited quote each of the
 * nine tiles shows. Every number is a count of saved records (coverage, live screen
 * payloads, learning-loop entries); every quote comes from provenanceGraph (claim →
 * verbatim quote → source) or the verbatim quote bank. Nothing is estimated here.
 */
import type { GevLive, GevLock, GevRehearsal } from "./godseye-brain";
import type { ArcLive, LabLive, MirrorLive, PrintLive, TideLive, TraitLive, VoiceLive } from "./godseye-mind";
import type { BankQuote, Coverage } from "./omni-coverage";
import { citedQuote, type CitedQuote, type ProofGraph } from "./provenance";
import { layersOf, TRAIT_LABELS, TRAIT_ORDER, type InferCite, type Inferred, type MindprintInference } from "./omni-infer";
import type { InteractionTool, Mindprint } from "./types";

export type TileScreen = "lock" | "brain" | "rehearse" | "arc" | "print" | "lab" | "voice" | "tide" | "mirror";
export type TileTone = "cyan" | "amber" | "good" | "bad" | "dim";
export type TileStat = { label: string; value: string; tone: TileTone; inferred?: { p: number; basis: string; cites: InferCite[] }; hint?: string };
export type TileFacts = { stats: TileStat[]; quote: CitedQuote | null };
export type TileLive = GevLive & { lock: GevLock; rehearsal: GevRehearsal | null; arc: ArcLive | null; print: PrintLive | null; lab: LabLive | null; voice: VoiceLive | null; tide: TideLive | null; mirror: MirrorLive | null };

const ENTITY: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—", hellip: "…" };
/** Decode HTML entities for DISPLAY only (&#x2019; → ’, &#x27; → '). Stored text and verbatim matching
 * keep the original string. Two passes cover double-encoded text (&amp;#x2019;). */
export function displayText(s: string | undefined | null): string {
  let out = s ?? "";
  for (let pass = 0; pass < 2 && out.includes("&"); pass++) {
    out = out.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (raw, code: string) => {
      const c = code.toLowerCase();
      if (c[0] !== "#") return ENTITY[c] ?? raw;
      const n = c[1] === "x" ? parseInt(c.slice(2), 16) : parseInt(c.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff && (n < 0xd800 || n > 0xdfff) ? String.fromCodePoint(n) : raw;
    });
  }
  return out;
}

/** An inferred readout: shown with its probability and citations, never as a confirmed count. */
const inf = (label: string, x: Inferred<unknown> | null | undefined, value: string): TileStat | null =>
  x ? { label, value, tone: "amber", inferred: { p: x.p, basis: x.basis, cites: x.cites } } : null;
/** A user-activity counter at zero: show what is ready to do instead of a bare 0. */
const ready = (label: string, value: string, hint: string): TileStat => ({ label, value, tone: "dim", hint });
/** A confirmed count, or the next step that would produce one when it is zero (never a bare 0). */
const nz = (label: string, n: number, next: string, hint: string, tone?: TileTone): TileStat => (n > 0 ? stat(label, n, tone) : ready(label, next, hint));
const stat = (label: string, n: number | string, tone?: TileTone): TileStat =>
  ({ label, value: String(n), tone: tone ?? (typeof n === "number" ? (n > 0 ? "cyan" : "amber") : "cyan") });
const ratio = (a: number, b: number): TileStat["value"] => (b ? a + "/" + b : "—");
const fromBank = (q: BankQuote | undefined): CitedQuote | null => (q ? { text: q.text, host: q.host, url: q.url, name: q.name } : null);
const span = (a?: number, b?: number) => (a && b ? (a === b ? String(a) : a + "–" + String(b).slice(-2)) : "—");
const fromInfer = (c: InferCite | undefined, code?: string, claim?: string): CitedQuote | null => (c ? { ...c, code, claim, inferred: true } : null);
const EMPTY_INFERENCE: MindprintInference = { hypotheses: [], dates: [], span: null, traits: {} };

/** Headline readouts and quote for every tile. `labKey` picks the Lab hypothesis whose quote is shown.
 * Confirmed counts come first; where a count is zero, an inferred value (with probability and citations)
 * or, for user-activity counters, a readiness metric takes its place. */
export function tileFacts(i: { mp: Mindprint; live: TileLive; coverage: Coverage; proof: ProofGraph | null; bank: BankQuote[]; labKey?: string | null; inference?: MindprintInference }): Record<TileScreen, TileFacts> {
  const { mp, live, coverage: c, proof, bank } = i, I = i.inference ?? EMPTY_INFERENCE;
  const used = (tool: InteractionTool) => (mp.interactions ?? []).filter(x => x.tool === tool);
  const landed = (tool: InteractionTool) => used(tool).filter(x => x.result === "landed").length;
  const own = bank.filter(q => q.voice), pool = own.length ? own : bank;
  // Different tiles show different quotes where the bank allows it.
  const pick = (n: number) => fromBank(pool[Math.min(n, pool.length - 1)]);
  const hyps = proof?.claims.filter(x => x.kind === "hypothesis") ?? [], traits = proof?.claims.filter(x => x.kind === "trait") ?? [];
  const labClaim = (i.labKey && hyps.find(x => x.key === i.labKey)) || hyps[0];
  const dated = bank.filter(q => q.year).sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
  const lockPct = Math.round(Number(live.lock.lock) * 100);
  const decided = live.lab?.h.filter(h => h.out) ?? [];
  const held = decided.filter(h => h.out === "yes").length;
  const top = live.lab?.h.reduce((m, h) => Math.max(m, h.p), 0) ?? 0;
  const cited = (live.rehearsal?.seg ?? []).filter(s => s.opts.some(o => o.r === "g")).length;
  const traitsRead = live.print?.dims.filter(d => d.known).length ?? c.traits.known;
  const traitsTotal = live.print?.dims.length ?? c.traits.total;
  const H = I.hypotheses, h0 = H[0], infTraits = Object.values(I.traits).filter(Boolean) as Inferred<number>[];
  const infTraitP = infTraits.length ? { inferred: true as const, value: infTraits.length, p: Math.round(infTraits.reduce((n, t) => n + t.p, 0) / infTraits.length), basis: infTraits.length + " trait positions read from quoted language", cites: infTraits.flatMap(t => t.cites).slice(0, 3) } : null;
  const hypCount = (h: number) => (h > 0 ? stat("Cited hypotheses", h) : inf("Hypotheses", h0 && { ...h0, p: Math.round(H.reduce((n, x) => n + x.p, 0) / H.length), basis: H.length + " drafted from saved quotes: " + H.map(x => x.short).join(", ") }, String(H.length)) ?? ready("Cited hypotheses", "Rebuild", "Rebuild analysis reads the saved sources for cited hypotheses; drafts need two quotes with the same pattern"));
  const traitStat = traitsRead ? stat("Traits read", ratio(traitsRead, traitsTotal), "cyan") : inf("Traits read", infTraitP, infTraits.length + "/" + TRAIT_ORDER.length) ?? ready("Traits read", "Need quotes", "Trait positions need at least three quotes with their language");
  const rules = live.voice?.rules.length ?? 0;
  const dCount = I.dates.length, dSpan = I.span;
  const infDated = (label: string) => inf(label, I.dates[0] && { ...I.dates[0], p: Math.round(I.dates.reduce((n, d) => n + d.p, 0) / dCount), basis: dCount + " dates read from phrasing (since / founded / joined), years in the text, tenure and publication years", cites: I.dates.map(d => d.cites[0]).slice(0, 3) }, String(dCount));
  const infSpan = (label: string) => inf(label, dSpan, span(dSpan?.value[0], dSpan?.value[1]));
  const loopNext = (n: number, what: string, hint: string) => ready(what, n ? n + " ready" : "Start", hint);
  const steps = live.rehearsal?.seg.length ?? 0;
  return {
    lock: { quote: null, stats: [
      stat("Identity lock", Number.isFinite(lockPct) ? lockPct + "%" : "—", lockPct >= 60 ? "good" : lockPct >= 30 ? "amber" : "bad"),
      nz("Sources kept", live.lock.kept, "Add source", "Add a source that names them, or run Auto Research"), live.lock.cut ? stat("Namesakes cut", live.lock.cut, "dim") : nz("Sources found", live.lock.found ?? live.lock.kept + live.lock.cut, "Research", "Run Auto Research to find sources that name them", "dim")] },
    brain: { quote: pick(1), stats: [nz("Records", Math.max(0, live.nodes.length - 2), "Add source", "Add a source with their own words"), nz("Bound sources", c.sources.bound, "Bind", "Confirm which saved sources are about this person in Lock"), nz("Own-voice quotes", c.quotes.ownVoice, "Find posts", "Auto Research adds posts and talks in their own words")] },
    lab: { quote: citedQuote(proof, labClaim) ?? fromInfer(h0?.cites[0], h0?.code, h0?.value), stats: [hypCount(c.hypotheses.cited),
      top ? stat("Top probability", top + "%") : inf("Top probability", h0, h0 ? h0.p + "%" : "") ?? ready("Top probability", "Rebuild", "Probabilities come with cited or inferred hypotheses"),
      decided.length ? stat("Held / decided", ratio(held, decided.length), "good") : loopNext(live.lab?.h.length ?? H.length, "To verify", "Log whether a hypothesis held after you use it; nothing has been logged yet")] },
    print: { quote: citedQuote(proof, traits[0]) ?? pick(2), stats: [traitStat, nz("Own-voice quotes", c.quotes.ownVoice, "Find posts", "Auto Research adds posts and talks in their own words"),
      live.print?.calib.total ? stat("Predictions held", ratio(live.print.calib.conf, live.print.calib.total), "good") : loopNext(traitsRead || infTraits.length, "To verify", "Predictions are checked when you log an outcome; none logged yet")] },
    voice: { quote: pick(0), stats: [rules ? stat("Cited rules", rules) : inf("Rules", h0 && { ...h0, basis: "No cited rules yet; " + H.length + " drafted hypotheses guide scoring" }, String(H.length)) ?? ready("Cited rules", "Rebuild", "Rebuild analysis turns cited hypotheses into rules"),
      used("voice").length ? stat("Lines tested", used("voice").length, "cyan") : (rules || H.length) ? ready("Ready to test", (rules || H.length) + " rules", (rules || H.length) + " rules ready: type a line below or quote one in the chat") : ready("Ready to test", "Patterns", "Lines score from general patterns until rules exist"),
      landed("voice") ? stat("Landed", landed("voice"), "good") : ready("Next", used("voice").length ? "Log result" : "Test a line", used("voice").length ? "Say “it landed” in the chat to log a result" : "Results appear after you test a line")] },
    arc: { quote: c.trail.dated ? null : fromInfer(I.dates[I.dates.length - 1]?.cites[0]), stats: [
      c.trail.dated ? stat("Dated records", c.trail.dated) : infDated("Dated records") ?? ready("Dated records", "Add dates", "Add dates in the Life Trail or run Auto Research"),
      live.arc ? stat("Span", span(live.arc.y0, live.arc.y1), "cyan") : infSpan("Span") ?? ready("Span", "Need 2 dates", "A span needs two dated records"),
      c.trail.total > c.trail.dated ? stat("Source context", c.trail.total - c.trail.dated, "dim") : stat("Source context", c.trail.total ? "None" : "—", "good")] },
    tide: { quote: fromBank(dated[0]) ?? fromInfer(I.dates[I.dates.length - 1]?.cites[0]), stats: [
      Math.max(c.tones.dated, c.quotes.dated) ? stat("Dated quotes", Math.max(c.tones.dated, c.quotes.dated)) : infDated("Dated quotes") ?? ready("Dated quotes", "Research", "Auto Research adds dated posts and talks"),
      nz("Tone reads", c.tones.cited, I.dates.length ? "Rebuild" : "Research", "Rebuild analysis adds cited tone reads for dated quotes"),
      live.tide ? stat("Years", span(live.tide.y0, live.tide.y1), "cyan") : infSpan("Years") ?? ready("Years", "Need 2 dates", "A span needs two dated quotes")] },
    rehearse: { quote: citedQuote(proof, hyps[1] ?? hyps[0]) ?? fromInfer((H[1] ?? h0)?.cites[0], (H[1] ?? h0)?.code, (H[1] ?? h0)?.value), stats: [hypCount(c.hypotheses.cited),
      steps ? stat("Cited steps", ratio(cited, steps), cited ? "good" : "amber") : inf("Steps", h0 && { ...h0, basis: "Talk-track steps drafted from " + H.length + " inferred hypotheses" }, String(new Set(H.map(h => h.step)).size)) ?? ready("Cited steps", "Rebuild", "Steps are drafted from hypotheses"),
      used("rehearse").length ? stat("Lines tried", used("rehearse").length, "cyan") : (steps || H.length) ? ready("Ready", (steps || new Set(H.map(h => h.step)).size) + " steps", "Rehearse a step in the chat to start the learning loop") : ready("Next", "Rebuild", "A talk track needs hypotheses first")] },
    mirror: { quote: pick(3), stats: [traitStat, nz("Own-voice quotes", c.quotes.ownVoice, "Find posts", "Auto Research adds posts and talks in their own words"),
      used("mirror").length ? stat("Drafts read", used("mirror").length, "cyan") : ready("Next", "Paste draft", "Paste a draft below to compare it with how they write")] },
  };
}

/** PRINT / MIRROR rows built only from inferred trait positions, in the PRINT order (matches mirrorRead).
 * `known` marks rows with an inferred position; callers must label the whole view as inferred. */
export function inferredDims(traits: MindprintInference["traits"]): TraitLive[] {
  return TRAIT_ORDER.map(k => {
    const t = traits[k], [l, r] = TRAIT_LABELS[k], side = t && t.value >= 50 ? r : l;
    const c = t?.cites[0];
    return { l, r, v: t?.value ?? 50, known: !!t, title: t ? "Inferred: leans " + side.toLowerCase() : "Not enough quoted language", say: t ? t.basis : "", avoid: "", ht: t ? t.basis : "", hears: "", fix: "", yt: "",
      q: c ? [["“" + c.text + "”", (c.host + " · " + c.name).toUpperCase()]] : [], cite: c ? c.text + " · " + c.host : "No citation" };
  });
}
const ARC_LANE: Record<string, string> = { history: "mem", affiliations: "mem", decisions: "dec", communication: "lead", work: "think", business: "think" };
/** An ARC payload drawn only from inferred dates (at least two). Every record keeps its verbatim text and source. */
export function inferredArc(I: MindprintInference): ArcLive | null {
  if (I.dates.length < 2 || !I.span) return null;
  const [y0, y1] = I.span.value;
  return { y0: y0 === y1 ? y0 - 1 : y0, y1, eras: [], thr: [], rec: I.dates.map((d, i) => ({ y: d.value + 0.5, c: ARC_LANE[layersOf(d.unit.text)[0] ?? "work"], code: "IN" + (i + 1), t: d.unit.text, s: d.unit.host, conf: d.p, r: d.basis })) };
}
