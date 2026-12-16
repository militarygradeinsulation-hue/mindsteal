/**
 * One View tile data: the three headline readouts and the cited quote each of the
 * nine tiles shows. Every number is a count of saved records (coverage, live screen
 * payloads, learning-loop entries); every quote comes from provenanceGraph (claim →
 * verbatim quote → source) or the verbatim quote bank. Nothing is estimated here.
 */
import type { GevLive, GevLock, GevRehearsal } from "./godseye-brain";
import type { ArcLive, LabLive, MirrorLive, PrintLive, TideLive, VoiceLive } from "./godseye-mind";
import type { BankQuote, Coverage } from "./omni-coverage";
import { citedQuote, type CitedQuote, type ProofGraph } from "./provenance";
import type { InteractionTool, Mindprint } from "./types";

export type TileScreen = "lock" | "brain" | "rehearse" | "arc" | "print" | "lab" | "voice" | "tide" | "mirror";
export type TileTone = "cyan" | "amber" | "good" | "bad" | "dim";
export type TileStat = { label: string; value: string; tone: TileTone };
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

const stat = (label: string, n: number | string, tone?: TileTone): TileStat =>
  ({ label, value: String(n), tone: tone ?? (typeof n === "number" ? (n > 0 ? "cyan" : "amber") : "cyan") });
const ratio = (a: number, b: number): TileStat["value"] => (b ? a + "/" + b : "—");
const fromBank = (q: BankQuote | undefined): CitedQuote | null => (q ? { text: q.text, host: q.host, url: q.url, name: q.name } : null);
const span = (a?: number, b?: number) => (a && b ? (a === b ? String(a) : a + "–" + String(b).slice(-2)) : "—");

/** Headline readouts and quote for every tile. `labKey` picks the Lab hypothesis whose quote is shown. */
export function tileFacts(i: { mp: Mindprint; live: TileLive; coverage: Coverage; proof: ProofGraph | null; bank: BankQuote[]; labKey?: string | null }): Record<TileScreen, TileFacts> {
  const { mp, live, coverage: c, proof, bank } = i;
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
  return {
    lock: { quote: null, stats: [
      stat("Identity lock", Number.isFinite(lockPct) ? lockPct + "%" : "—", lockPct >= 60 ? "good" : lockPct >= 30 ? "amber" : "bad"),
      stat("Sources kept", live.lock.kept), stat("Namesakes cut", live.lock.cut, "dim")] },
    brain: { quote: pick(1), stats: [stat("Records", Math.max(0, live.nodes.length - 2)), stat("Bound sources", c.sources.bound), stat("Own-voice quotes", c.quotes.ownVoice)] },
    lab: { quote: citedQuote(proof, labClaim), stats: [stat("Cited hypotheses", c.hypotheses.cited), stat("Top probability", top ? top + "%" : "—", top ? "cyan" : "amber"), stat("Held / decided", ratio(held, decided.length), decided.length ? "good" : "dim")] },
    print: { quote: citedQuote(proof, traits[0]) ?? pick(2), stats: [stat("Traits read", ratio(traitsRead, traitsTotal), traitsRead ? "cyan" : "amber"), stat("Own-voice quotes", c.quotes.ownVoice),
      stat("Predictions held", ratio(live.print?.calib.conf ?? 0, live.print?.calib.total ?? 0), live.print?.calib.total ? "good" : "dim")] },
    voice: { quote: pick(0), stats: [stat("Cited rules", live.voice?.rules.length ?? 0), stat("Lines tested", used("voice").length, "cyan"), stat("Landed", landed("voice"), landed("voice") ? "good" : "dim")] },
    arc: { quote: null, stats: [stat("Dated records", c.trail.dated), stat("Span", span(live.arc?.y0, live.arc?.y1), live.arc ? "cyan" : "dim"), stat("Undated", c.trail.total - c.trail.dated, "dim")] },
    tide: { quote: fromBank(dated[0]), stats: [stat("Dated quotes", Math.max(c.tones.dated, c.quotes.dated)), stat("Tone reads", c.tones.cited), stat("Years", span(live.tide?.y0, live.tide?.y1), live.tide ? "cyan" : "dim")] },
    rehearse: { quote: citedQuote(proof, hyps[1] ?? hyps[0]), stats: [stat("Cited hypotheses", c.hypotheses.cited), stat("Cited steps", ratio(cited, live.rehearsal?.seg.length ?? 0), cited ? "good" : "amber"), stat("Lines tried", used("rehearse").length, "cyan")] },
    mirror: { quote: pick(3), stats: [stat("Traits read", ratio(traitsRead, traitsTotal), traitsRead ? "cyan" : "amber"), stat("Own-voice quotes", c.quotes.ownVoice), stat("Drafts read", used("mirror").length, "cyan")] },
  };
}
