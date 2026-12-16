/**
 * Live data for the God's Eye brain screen (public/gev/brain.html).
 * Every node is a facts-only scene record: a verbatim excerpt from an
 * identity-bound saved source. Nodes sit in the functional zone their own
 * words name (brain-zones.ts). Nothing here is sample data.
 */
import type { Mindprint } from "./types";
import { buildIntelligenceScene, type SceneRecord } from "./intelligence-view";
import { zonesFor, zonePoint, zone } from "./brain-zones";
import { factsOnlyMindprint } from "./facts-only";
import { personDataBrokerUrl } from "./identity-resolution";


export type GevNode = {
  id: string; code: string; g: "cortex" | "limbic" | "memory" | "autopilot" | "senses";
  p: [number, number, number]; surf: boolean; region: string; category: string; tag: string;
  cites: number; year: number; conf: number | null; title: string; quote: string; read: string; hyp?: boolean;
  url?: string; source?: string;
};
export type GevLink = [string, string, "x" | "s"];
export type GevLive = {
  subject: string; headline: string; nodes: GevNode[]; links: GevLink[];
  steps: { k: string; d: string }[]; path: string[]; question: string; answer: string;
  sources: number; outcomes: number; minYear: number; footer: string;
};

const GROUP: Record<string, GevNode["g"]> = {
  decisions: "cortex", communication: "cortex", work: "memory", history: "memory",
  affiliations: "limbic", business: "limbic", sources: "senses", review: "autopilot",
};
const PREFIX: Record<GevNode["g"], string> = { cortex: "TH", limbic: "LM", memory: "MM", autopilot: "HYP", senses: "IN" };
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

export function godsEyeBrain(mp: Mindprint, now = new Date()): GevLive {
  const scene = buildIntelligenceScene(mp, []);
  const year = now.getFullYear();
  const records = scene.records.filter((r) => r.provenance !== "synthetic demo").slice(0, 46);
  const perSource = new Map<string, number>();
  for (const r of records) if (r.sourceKey) perSource.set(r.sourceKey, (perSource.get(r.sourceKey) ?? 0) + 1);
  const counts: Record<string, number> = {};
  const nodes: GevNode[] = records.map((r: SceneRecord) => {
    const g = GROUP[r.layer] ?? "cortex";
    const hits = zonesFor(r.layer === "sources" ? "" : r.title + " " + r.detail, r.layer);
    const z = zone(hits[0].id);
    const pt = zonePoint(hits[0].id, r.id);
    counts[g] = (counts[g] ?? 0) + 1;
    return {
      id: r.id, code: PREFIX[g] + "-" + String(counts[g]).padStart(2, "0"), g,
      p: [pt.x, pt.y, pt.z * .3], surf: true,
      region: z.area.toUpperCase(), category: z.label.toUpperCase(), tag: clip(r.title, 26).toUpperCase(),
      cites: r.sourceKey ? perSource.get(r.sourceKey) ?? 1 : 1, year: r.year ?? year, conf: null,
      title: clip(r.title, 90), quote: r.layer === "sources" ? r.sourceName : "“" + clip(r.detail, 260) + "”",
      read: z.question + " (Lit by " + hits[0].why + ".)", url: r.url, source: r.sourceName,
    };
  });
  const name = mp.subject.name || "Subject";
  const core: GevNode = {
    id: "core", code: "CORE", g: "cortex", p: [-.1, .02, .05], surf: false, region: "THALAMUS · CORE", category: "ALL RECORDS",
    tag: "CORE", cites: records.length, year: scene.minYear ?? year, conf: null, title: name,
    quote: records.length + " source-traceable records from " + perSource.size + " saved sources.",
    read: "Pick a synapse to see the exact quote, the area it lights and the next question to ask.",
  };
  // The screen draws its source streams into the "intake" node: all saved sources.
  const eye = zone("observe");
  const intake: GevNode = {
    id: "intake", code: "IN-00", g: "senses", p: [eye.x, eye.y, .2], surf: true, region: eye.area.toUpperCase(), category: "SENSORY INPUT",
    tag: "SAVED SOURCES", cites: perSource.size, year: scene.minYear ?? year, conf: null, title: perSource.size + " saved sources",
    quote: "Identity-bound captures that every synapse cites. Broker and contact-data pages are blocked.",
    read: "Open a synapse to see which capture it came from.",
  };
  // Links: records that share a saved source, plus the core to each source's first record.
  const links: GevLink[] = [];
  const firstOf = new Map<string, string>();
  for (const n of records) {
    if (!n.sourceKey) continue;
    const first = firstOf.get(n.sourceKey);
    if (first) links.push([first, n.id, "s"]);
    else { firstOf.set(n.sourceKey, n.id); links.push(["core", n.id, "x"], ["intake", n.id, "s"]); }
  }
  const top = nodes.filter((n) => n.g !== "senses").slice(0, 4);
  return {
    subject: name.toUpperCase(),
    headline: [mp.subject.role, mp.subject.company].filter((v) => v && !/not provided|unknown/i.test(v)).join(" · ").toUpperCase(),
    nodes: [core, intake, ...nodes], links,
    path: [...top.slice(0, 3).map((n) => n.id), "core"],
    steps: top.map((n) => ({ k: n.category.split(" ")[0].replace(/&$/, ""), d: clip(n.title, 42) })),
    question: top[0] ? "“" + zone(zonesFor(top[0].title + " " + top[0].quote, undefined)[0].id).question + "”" : "“What does the record show?”",
    answer: top.length ? "Path: " + top.map((n) => n.code).join(" → ") + ". Read each quote before you answer." : "Not enough saved records yet.",
    sources: perSource.size, outcomes: (mp.predictionOutcomes ?? []).length,
    minYear: Math.min(year - 1, scene.minYear ?? year - 12),
    footer: "PUBLIC PROFESSIONAL SIGNALS ONLY · REGIONS ARE A MAP, NOT MEASURED BRAIN ACTIVITY",
  };
}

// ---------------------------------------------------------------- Identity lock

export type GevLock = { subjectLine: string; res: [string, string, number][]; found: number; cut: number; blocked: number; lock: string };
/** Real counts for the identity-lock screen: saved captures, the pages the
 * identity check dropped as namesakes, broker pages blocked, and what locked. */
export function godsEyeLock(mp: Mindprint): GevLock {
  const all = mp.sources ?? [];
  const kept = factsOnlyMindprint(mp).sources ?? [];
  const blocked = all.filter((s) => s.url && personDataBrokerUrl(s.url)).length;
  const cut = Math.max(0, all.length - kept.length - blocked);
  const ok = (v?: string) => !!v && !/not provided|unknown/i.test(v);
  const nodes = buildIntelligenceScene(mp, []).records.length;
  const subjectLine = [mp.subject.name, mp.subject.role, mp.subject.company].filter(ok).join(" · ").toUpperCase();
  return {
    subjectLine, found: all.length, cut, blocked,
    lock: all.length ? (kept.length / all.length).toFixed(3) : "0.000",
    res: [
      ["Saved captures", String(all.length), 1],
      ["Employer", ok(mp.subject.company) ? mp.subject.company + " ✓" : "Not confirmed", 4],
      ["Title", ok(mp.subject.role) ? mp.subject.role + " ✓" : "Not confirmed", 4],
      ["Namesakes / unbound", cut + " cut", 3],
      ["Broker pages", blocked + " blocked", 3],
      ["Synapses wired", String(nodes), 6],
    ],
  };
}

// ---------------------------------------------------------------- Rehearsal
const hostOf = (u: string) => { try { return new URL(/^https?:/i.test(u) ? u : "https://" + u).hostname.replace(/^www\./, ""); } catch { return "saved record"; } };
type CkOpt = { id: string; short: string; full: string; d: [number, number]; r: "g" | "a" | "r"; says: string; cite: string; fix?: string; ask?: [string, string]; bring?: string };
export type GevRehearsal = { seg: { k: string; opts: CkOpt[] }[]; draft: Record<string, string>; subjectLine: string; briefName: string; hypotheses: number };
const SEGMENTS: [string, RegExp][] = [
  ["OPEN", /communic|language|attention|style/i],
  ["PROBLEM", /priorit|motiv|drive|pressure|goal|value/i],
  ["OFFER", /decision|strateg|change|planning/i],
  ["PROOF", /proof|evidence|learning|execution|data/i],
  ["ASK", /trust|relationship|risk|buying|leader/i],
];
/** Talk-track options built only from cited hypotheses. Each segment offers the
 * cited approach (green, lift scaled by the hypothesis' probability) or a
 * generic version with no cited support (amber). Directional, not a forecast. */
export function godsEyeRehearsal(mp: Mindprint): GevRehearsal | null {
  const inf = factsOnlyMindprint(mp).dossier?.inferences ?? [];
  if (inf.length < 2) return null;
  // Category matches first, then any unused hypothesis fills an empty segment.
  const used = new Set<number>();
  const take = (j: number) => { used.add(j); return { f: inf[j], n: j + 1 }; };
  const first = SEGMENTS.map(([, re]) => { const j = inf.findIndex((f, k) => !used.has(k) && re.test(f.category)); return j >= 0 ? take(j) : undefined; });
  const hits = first.map((h) => h ?? (() => { const j = inf.findIndex((_, k) => !used.has(k)); return j >= 0 ? take(j) : undefined; })());
  const seg = SEGMENTS.map(([k], si) => {
    const hit = hits[si];
    const gen: CkOpt = { id: k[0].toLowerCase() + "0", short: "Generic version", full: "Standard " + k.toLowerCase() + " with no cited angle", d: [-1, -3], r: "a", says: "No cited reason this lands with them.", cite: "No citation", fix: hit ? "Use the cited point: " + clip(hit.f.claim, 70) : "Add a cited source first." };
    if (!hit) return { k, opts: [gen] };
    const p = Math.max(.3, Math.min(.95, hit.f.probability > 1 ? hit.f.probability / 100 : hit.f.probability));
    const q = hit.f.supporting[0];
    const cited: CkOpt = {
      id: k[0].toLowerCase() + "1", short: clip(hit.f.claim, 22), full: clip(hit.f.claim, 120),
      d: [Math.round(2 + p * 6), Math.round(3 + p * 9)], r: "g",
      says: hit.f.prediction ? "Watch for: " + clip(hit.f.prediction, 110) : q ? "“" + clip(q.text, 110) + "”" : "Consistent with the record.",
      cite: "H-" + String(hit.n).padStart(2, "0") + " · " + Math.round(p * 100) + "%",
      ...(hit.f.wouldChangeIf ? { ask: ["What would change your mind?", clip(hit.f.wouldChangeIf, 110)] as [string, string] } : {}),
      ...(q ? { bring: "The source: " + clip(hostOf(q.sourceUrl), 60) } : {}),
    };
    return { k, opts: [gen, cited] };
  });
  const ok = (v?: string) => !!v && !/not provided|unknown/i.test(v);
  return {
    seg, draft: Object.fromEntries(seg.map((s) => [s.k, s.opts[0].id])), hypotheses: inf.length,
    subjectLine: [mp.subject.name, mp.subject.role].filter(ok).join(" · ").toUpperCase(),
    briefName: [mp.subject.name, mp.subject.role].filter(ok).join(", "),
  };
}
