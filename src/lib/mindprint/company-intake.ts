import { updateCompanyMember, type CompanyIntelligence } from "./company";
import type { AppState, CompanyMember, CompanyWorkspace, Mindprint } from "./types";

/** Canonical https://www.linkedin.com/in/<slug> or null when not a personal profile URL. */
export function canonicalLinkedIn(raw: string): string | null {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { return null; }
  if (u.protocol !== "https:" || !/(^|\.)linkedin\.com$/i.test(u.hostname)) return null;
  if (u.username || u.password || u.port) return null;
  const encoded = u.pathname.match(/^\/in\/([^/]+)\/?$/)?.[1];
  if (!encoded) return null;
  let slug: string;
  try { slug = decodeURIComponent(encoded); } catch { return null; }
  return /^[A-Za-z0-9_-]{3,100}$/.test(slug) ? `https://www.linkedin.com/in/${slug.toLowerCase()}` : null;
}

export function parseLinkedInList(text: string, existing: string[] = []) {
  const seen = new Set(existing.map(e => canonicalLinkedIn(e) ?? e));
  const valid: string[] = [], invalid: string[] = [], duplicate: string[] = [];
  for (const token of text.split(/[\s,;]+/).map(t => t.trim()).filter(Boolean)) {
    const c = canonicalLinkedIn(token);
    if (!c) invalid.push(token);
    else if (seen.has(c)) duplicate.push(token);
    else { seen.add(c); valid.push(c); }
  }
  return { valid, invalid, duplicate };
}

/** Queues pending members per URL. Name is a neutral placeholder from the URL slug, not a guessed identity. */
export function queueLinkedInMembers(w: CompanyWorkspace, urls: string[], at: string, makeId: () => string): CompanyWorkspace {
  const { valid } = parseLinkedInList(urls.join("\n"), w.members.flatMap(m => m.linkedinUrl ? [m.linkedinUrl] : []));
  const added: CompanyMember[] = valid.map(url => ({ id: makeId(), name: `Pending scan · ${url.split("/in/")[1]}`, role: "", department: "", membershipRole: "team", linkedinUrl: url, consentStatus: "pending", createdAt: at, updatedAt: at }));
  return added.length ? { ...w, members: [...w.members, ...added], updatedAt: at } : w;
}

/** Adds saved Mindprints as pending members. Skips scans already in this company; first becomes leader only if none is set. */
export function addScansToCompany(w: CompanyWorkspace, scans: Mindprint[], at: string, makeId: () => string) {
  const linked = new Set(w.members.flatMap(m => m.mindprintId ? [m.mindprintId] : []));
  let next = w, added = 0, skipped = 0;
  for (const mp of scans) {
    if (mp.demo || linked.has(mp.id)) { skipped++; continue; }
    const id = makeId();
    const leader = !next.leaderMemberId;
    next = updateCompanyMember({ ...next, leaderMemberId: leader ? id : next.leaderMemberId }, { id, name: mp.subject.name, role: mp.subject.role ?? "", department: "", membershipRole: leader ? "owner" : "team", mindprintId: mp.id, linkedinUrl: mp.subject.linkedinUrl, consentStatus: "pending", createdAt: at, updatedAt: at });
    linked.add(mp.id); added++;
  }
  return { workspace: { ...next, updatedAt: at }, added, skipped };
}

/** Links a saved scan to the exact member/company; consent stays pending. Returns linked=false when the target vanished. */
export function linkScanToMember(s: AppState, workspaceId: string, memberId: string, mp: Pick<Mindprint, "id" | "subject">, at: string): { state: AppState; linked: boolean } {
  let linked = false;
  const companyWorkspaces = (s.companyWorkspaces ?? []).map(w => {
    if (w.id !== workspaceId || w.deletedAt) return w;
    const member = w.members.find(m => m.id === memberId);
    if (!member) return w;
    const placeholder = member.name.startsWith("Pending scan · ");
    try {
      const next = updateCompanyMember(w, { ...member, name: placeholder && mp.subject.name ? mp.subject.name : member.name, role: member.role || (mp.subject.role && mp.subject.role !== "Role not provided" ? mp.subject.role : ""), mindprintId: mp.id, consentStatus: "pending", updatedAt: at });
      linked = true; return next;
    } catch { return w; }
  });
  return { state: { ...s, companyWorkspaces }, linked };
}

export interface GoldenOverlap { id: string; reportId: string; reportTitle: string; item: string; kind: "finding" | "leak"; verified: boolean; terms: string[]; members: { id: string; name: string; mindprintId: string }[]; signals: string[] }
const STOP = new Set("about after their there these those which would could should because where while being other process company team people report finding issue".split(" "));
const tokens = (t: string) => new Set(t.toLowerCase().match(/[a-z]{5,}/g)?.filter(x => !STOP.has(x)) ?? []);

/** Theme overlap between Golden Report items and authorized staff evidence. Hypotheses only — never causation. */
export function goldenOverlaps(w: CompanyWorkspace, d: CompanyIntelligence): GoldenOverlap[] {
  const out: GoldenOverlap[] = [];
  const signals = d.sections.flatMap(s => s.signals);
  for (const r of (w.goldenReports ?? []).filter(r => !r.deletedAt)) {
    const items = [...r.findings.map(f => ({ kind: "finding" as const, item: f.title, text: `${f.title} ${f.summary}`, verified: f.verified })), ...r.leaks.map(l => ({ kind: "leak" as const, item: l.name, text: `${l.name} ${l.rootCause ?? ""}`, verified: false }))];
    items.forEach((it, i) => {
      const words = tokens(it.text);
      const themeHits = d.themes.filter(t => words.has(t.term.toLowerCase()));
      const signalHits = signals.filter(g => [...tokens(g.label)].some(x => words.has(x)));
      if (!themeHits.length && !signalHits.length) return;
      const ids = new Set([...themeHits.flatMap(t => t.memberIds), ...signalHits.flatMap(g => g.people.map(p => p.memberId))]);
      const members = d.profiles.filter(p => ids.has(p.member.id)).map(p => ({ id: p.member.id, name: p.member.name, mindprintId: p.mp.id }));
      if (!members.length) return;
      out.push({ id: `${r.id}:${it.kind}:${i}`, reportId: r.id, reportTitle: `${r.title} v${r.version}`, item: it.item, kind: it.kind, verified: it.verified, terms: themeHits.map(t => t.term), members, signals: signalHits.map(g => g.label).slice(0, 4) });
    });
  }
  return out;
}
