/**
 * The Voice and Mirror readers, shared by the One View panels. Same rules as
 * public/gev/voice.html (vcRead) and mirror.html (mrRead) so a line scores the
 * same on the dashboard and on the full screen.
 */
import type { TraitLive, VoiceLive } from "./godseye-mind";

export type VoiceRead = { text: string; d: number; think: string; cite: string; keys: string[]; regions: [string, number][] };
export function voiceRead(text: string, voice: VoiceLive | null): VoiceRead {
  const low = " " + text.toLowerCase().replace(/[^a-z0-9$% ]+/g, " ") + " ";
  const hits = (voice?.rules ?? []).filter(r => r.terms.filter(w => low.includes(w)).length >= r.need);
  if (!hits.length) return { text, d: -4, think: "Nothing here sounds like what I care about.", cite: "No match to their cited patterns or logged results.", keys: [], regions: [["lang", -1]] };
  const d = hits.reduce((a, r) => a + r.w, 0);
  const neg = hits.filter(r => r.sign < 0), pos = hits.filter(r => r.sign > 0);
  const lead = (d < 0 ? neg : pos).concat(d < 0 ? pos : neg).slice(0, 2).map(r => r.think);
  return { text, d: Math.max(-20, Math.min(20, d)), think: lead.join(" "), cite: hits.slice(0, 3).map(r => r.cite).join(" · "), keys: [...new Set(hits.flatMap(r => r.keys ?? []))], regions: [["lang", d >= 0 ? 1 : -1], ...hits.map(r => [r.region, r.sign] as [string, number])] };
}

const count = (t: string, re: RegExp) => (t.match(re) ?? []).length;
const clamp = (x: number) => Math.max(5, Math.min(95, Math.round(x)));
/** Where a draft sits on the seven trait axes (0 = left label, 100 = right label). */
export function mirrorVals(t: string): number[] {
  const sents = t.split(/[.!?]+/).filter(x => x.trim().length > 2), words = t.split(/\s+/).filter(Boolean).length, avg = words / Math.max(1, sents.length);
  const nums = count(t, /\$?\d[\d,.]*\s?(k|%|min|minutes|days|weeks)?/gi);
  const first = (sents[0] || "").toLowerCase();
  const soft = count(t, /\b(hope|just|wanted to|happy to|would you be open|no worries|if you have time)\b/gi);
  const direct = /\d|\$|lane|door|losing|cost/.test(first) ? 25 : 60 + soft * 8;
  const concise = 15 + (avg - 8) * 3.5 + words / 12;
  const formal = 30 + count(t, /\b(regarding|pleased|leverage|utilize|solution|kindly|furthermore)\b/gi) * 12 - count(t, /\b\w+'(s|re|ll|t|ve|d)\b/gi) * 4;
  const data = 30 + nums * 14 - count(t, /\b(customers love|story|imagine|journey|visibility|vision)\b/gi) * 8;
  const concrete = 40 + count(t, /\b(lane|door|dock|truck|site|shift|load)\b/gi) * 10 - count(t, /\b(platform|transform|end to end|ecosystem|synergy|operations|leaders)\b/gi) * 8;
  const decisive = 50 + count(t, /\b(can we start|start on|by the \d|on the \d|30 days|this week)\b/gi) * 14 - count(t, /\b(explore|exploring|options|discuss|thoughts|open to)\b/gi) * 10;
  const we = 45 + count(t, /\b(your team|site lead|crew|your people|your site)\b/gi) * 12 - count(t, /\b(our|we|us)\b/gi) * 3;
  return [direct, concise, formal, data, concrete, decisive, we].map(clamp);
}
export type MirrorRead = { you: number[]; gaps: number[]; match: number; clashes: number; order: number[] };
export function mirrorRead(t: string, dims: TraitLive[]): MirrorRead {
  const you = mirrorVals(t);
  const gaps = dims.map((d, i) => (d.known ? Math.abs((you[i] ?? 50) - d.v) : 0));
  const known = Math.max(1, dims.filter(d => d.known).length);
  const match = Math.max(0, Math.round(100 - gaps.reduce((a, b) => a + b, 0) / known * 1.4));
  return { you, gaps, match, clashes: gaps.filter(g => g >= 18).length, order: gaps.map((_, i) => i).sort((a, b) => gaps[b] - gaps[a]) };
}
