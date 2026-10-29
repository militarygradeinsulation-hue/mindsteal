import { sanitizeGoldenReports } from "./golden-report";
import { z } from "zod";
import { buildModel, type Claim, type Model } from "./model";
import { scoreClaim } from "./scoring";
import type { CompanyWorkspace, CompanyMember, CompanyWorkflowLink, Mindprint, EvidenceRecord } from "./types";

const memberSchema = z.object({
  id: z.string().min(1), name: z.string().min(1), role: z.string().default(""), department: z.string().default(""),
  membershipRole: z.enum(["owner", "leader", "team"]).optional(),
  mindprintId: z.string().optional(), linkedinUrl: z.string().max(300).optional(), reportsToMemberId: z.string().optional(), responsibilities: z.string().optional(),
  consentStatus: z.enum(["pending", "authorized", "revoked"]).default("pending"), createdAt: z.string().default(""), updatedAt: z.string().default(""),
});
const actionSchema = z.object({ id: z.string().min(1), title: z.string().min(1), ownerMemberId: z.string().optional(), status: z.enum(["open", "in_progress", "done"]).default("open"), note: z.string().optional(), metric: z.string().optional(), createdAt: z.string().default(""), updatedAt: z.string().default("") });
const workflowSchema = z.object({ id:z.string().min(1),fromMemberId:z.string(),toMemberId:z.string(),type:z.enum(["collaborates","handoff","reports_to"]),status:z.enum(["confirmed","unverified"]).default("unverified"),notes:z.string().optional(),evidence:z.string().optional(),createdAt:z.string().default(""),updatedAt:z.string().default(""),deletedAt:z.string().optional() });
const workspaceSchema = z.object({ id: z.string().min(1), name: z.string().min(1), website:z.string().optional(), industry: z.string().optional(), description: z.string().optional(), leaderMemberId: z.string().optional(), leaderMindprintId: z.string().optional(), members: z.array(z.unknown()).default([]), actions: z.array(z.unknown()).default([]), relationships:z.array(z.unknown()).default([]), goldenReports:z.array(z.unknown()).default([]), createdAt: z.string().default(""), updatedAt: z.string().default(""), deletedAt: z.string().optional() });

export function reportingCycle(members: CompanyMember[], id: string, parent?: string): boolean {
  const seen = new Set([id]);
  let current = parent;
  while (current) {
    if (seen.has(current)) return true;
    seen.add(current);
    current = members.find(m => m.id === current)?.reportsToMemberId;
  }
  return false;
}

/** Merge whole roster revisions (including removals/revocations), but retain independent uploads and link tombstones. */
export function mergeCompanyWorkspaces(remote: unknown, local: unknown): CompanyWorkspace[] {
  const out = new Map<string, CompanyWorkspace>();
  const stamp = (w: CompanyWorkspace) => w.deletedAt && w.deletedAt > w.updatedAt ? w.deletedAt : w.updatedAt;
  for (const w of sanitizeCompanyWorkspaces(remote)) out.set(w.id, w);
  for (const w of sanitizeCompanyWorkspaces(local)) {
    const other = out.get(w.id);
    if (!other) { out.set(w.id, w); continue; }
    const winner = stamp(w) > stamp(other) || (stamp(w) === stamp(other) && w.deletedAt) ? w : other;
    const reports = new Map((other.goldenReports ?? []).map(r => [r.id, r]));
    for (const report of w.goldenReports ?? []) {
      const previous = reports.get(report.id);
      if (!previous || (report.deletedAt ?? report.uploadedAt) > (previous.deletedAt ?? previous.uploadedAt)) reports.set(report.id, report);
    }
    const links = new Map((other.relationships ?? []).map(l => [l.id, l]));
    for (const link of w.relationships ?? []) {
      const previous = links.get(link.id);
      if (!previous || (link.deletedAt ?? link.updatedAt) > (previous.deletedAt ?? previous.updatedAt)) links.set(link.id, link);
    }
    out.set(w.id, { ...winner, goldenReports: [...reports.values()], relationships: [...links.values()] });
  }
  return sanitizeCompanyWorkspaces([...out.values()]);
}

/** Invalid persisted members fail closed; authorization never derives from company text. */
export function sanitizeCompanyWorkspaces(value: unknown): CompanyWorkspace[] {
  if (!Array.isArray(value)) return [];
  const ids = new Set<string>();
  return value.flatMap(raw => {
    const parsed = workspaceSchema.safeParse(raw);
    if (!parsed.success || ids.has(parsed.data.id)) return [];
    const w = parsed.data; ids.add(w.id);
    const memberIds = new Set<string>(), scanIds = new Set<string>();
    const members = w.members.flatMap(rawMember => {
      const result = memberSchema.safeParse(rawMember);
      if (!result.success || memberIds.has(result.data.id)) return [];
      const m = result.data; memberIds.add(m.id);
      if (m.mindprintId && scanIds.has(m.mindprintId)) { m.mindprintId = undefined; m.consentStatus = "pending"; }
      if (m.mindprintId) scanIds.add(m.mindprintId);
      return [m];
    });
    const leader = members.find(m => m.id === w.leaderMemberId);
    for (const m of members) {
      if (m.id === leader?.id || !memberIds.has(m.reportsToMemberId ?? "") || reportingCycle(members, m.id, m.reportsToMemberId)) m.reportsToMemberId = undefined;
    }
    const actionIds = new Set<string>();
    const actions = w.actions.flatMap(rawAction => {
      const result = actionSchema.safeParse(rawAction);
      if (!result.success || actionIds.has(result.data.id)) return [];
      const a = result.data; actionIds.add(a.id);
      if (!memberIds.has(a.ownerMemberId ?? "")) a.ownerMemberId = undefined;
      return [a];
    });
    const links: CompanyWorkflowLink[] = [];
    for (const rawLink of w.relationships) {
      const result=workflowSchema.safeParse(rawLink);
      if (!result.success) continue;
      const link=result.data;
      if (link.fromMemberId===link.toMemberId || !memberIds.has(link.fromMemberId) || !memberIds.has(link.toMemberId) || links.some(l=>l.id===link.id)) continue;
      if (link.type==="reports_to" && link.status==="confirmed" && !link.deletedAt && members.find(m=>m.id===link.fromMemberId)?.reportsToMemberId!==link.toMemberId) link.status="unverified";
      links.push(link);
    }
    return [{ ...w, members, actions, relationships:links, goldenReports: sanitizeGoldenReports(w.goldenReports), leaderMemberId: leader?.id, leaderMindprintId: leader?.mindprintId }];
  });
}

export function updateCompanyMember(workspace: CompanyWorkspace, member: CompanyMember): CompanyWorkspace {
  const members = workspace.members.filter(m => m.id !== member.id);
  if (member.mindprintId && members.some(m => m.mindprintId === member.mindprintId)) throw new Error("This Mindprint is already linked to another member.");
  if (member.reportsToMemberId && !members.some(m => m.id === member.reportsToMemberId)) throw new Error("Reporting manager no longer exists.");
  if (member.id === workspace.leaderMemberId && member.reportsToMemberId) throw new Error("The designated leader must remain the hierarchy root.");
  if (reportingCycle(workspace.members, member.id, member.reportsToMemberId)) throw new Error("Reporting lines cannot form a cycle.");
  const previous = workspace.members.find(m => m.id === member.id);
  // A changed report requires a fresh authorization for that report.
  const next = previous && previous.mindprintId !== member.mindprintId ? { ...member, consentStatus: "pending" as const } : member;
  return { ...workspace, members: previous ? workspace.members.map(m => m.id === next.id ? next : m) : [...workspace.members, next], leaderMindprintId: next.id === workspace.leaderMemberId ? next.mindprintId : workspace.leaderMindprintId, updatedAt: member.updatedAt };
}
export function removeCompanyMember(w: CompanyWorkspace, id: string, at: string): CompanyWorkspace {
  return { ...w, relationships:(w.relationships??[]).filter(l=>l.fromMemberId!==id&&l.toMemberId!==id), members: w.members.filter(m => m.id !== id).map(m => ({ ...m, reportsToMemberId: m.reportsToMemberId === id ? undefined : m.reportsToMemberId })), actions: w.actions.map(a => ({ ...a, ownerMemberId: a.ownerMemberId === id ? undefined : a.ownerMemberId })), leaderMemberId: w.leaderMemberId === id ? undefined : w.leaderMemberId, leaderMindprintId: w.leaderMemberId === id ? undefined : w.leaderMindprintId, updatedAt: at };
}

export function saveCompanyLink(w:CompanyWorkspace, link:CompanyWorkflowLink):CompanyWorkspace {
  const parsed=workflowSchema.parse(link);
  if(parsed.fromMemberId===parsed.toMemberId || !w.members.some(m=>m.id===parsed.fromMemberId) || !w.members.some(m=>m.id===parsed.toMemberId)) throw new Error("Choose two different members of this company.");
  let next=w;
  if(parsed.type==="reports_to" && parsed.status==="confirmed" && !parsed.deletedAt) {
    const member=w.members.find(m=>m.id===parsed.fromMemberId);
    if(member) next=updateCompanyMember(w,{...member,reportsToMemberId:parsed.toMemberId,updatedAt:parsed.updatedAt});
  }
  const previous=(w.relationships??[]).find(l=>l.id===parsed.id);
  if(previous?.type==="reports_to" && previous.status==="confirmed" && (parsed.deletedAt || parsed.status!=="confirmed" || parsed.type!=="reports_to" || parsed.fromMemberId!==previous.fromMemberId || parsed.toMemberId!==previous.toMemberId)) {
    next={...next,members:next.members.map(m=>m.id===previous.fromMemberId&&m.reportsToMemberId===previous.toMemberId?{...m,reportsToMemberId:undefined}:m)};
  }
  return {...next,relationships:[...(next.relationships??[]).filter(l=>l.id!==parsed.id),parsed],updatedAt:parsed.updatedAt};
}

export interface CompanyProfile { member: CompanyMember; mp: Mindprint; model: Model }
export interface CompanyReference { memberId: string; name: string; mindprintId: string; confidence: number; evidenceCount: number; evidenceIds?:string[]; sources: { id: string; name: string; url?: string }[] }
export interface CompanySignal { key: string; label: string; people: CompanyReference[]; evidenceCount: number }
export interface CompanySection { title: string; signals: CompanySignal[] }
export interface CompanyWatch { id: string; kind: "VERIFIED OBSERVATION" | "HYPOTHESIS" | "UNKNOWN"; title: string; why: string; memberIds: string[]; support: string[]; action: string; metric: string; ownerMemberId?: string }
export interface CompanyBridge { id: string; memberIds: [string, string]; dimension: string; patterns: [string, string]; references: CompanyReference[]; action: string; confirmedReportingLine: boolean }

function sourceList(evidence: EvidenceRecord[]) {
  return [...new Map(evidence.map(e => [e.sourceId, { id: e.sourceId, name: e.sourceName, url: e.sourceUrl && /^https?:\/\//.test(e.sourceUrl) ? e.sourceUrl : undefined }])).values()];
}
function reference(p: CompanyProfile, c: Claim): CompanyReference {
  return { memberId: p.member.id, name: p.member.name, mindprintId: p.mp.id, confidence: c.confidence.score, evidenceCount: c.evidence.length, evidenceIds:c.evidence.map(e=>e.id), sources: sourceList(c.evidence) };
}

export function deriveCompany(w: CompanyWorkspace, mindprints: Mindprint[]) {
  const byId = new Map(mindprints.filter(m => !m.demo).map(m => [m.id, m]));
  const used = new Set<string>();
  const profiles: CompanyProfile[] = w.members.flatMap(member => {
    const mp = byId.get(member.mindprintId ?? "");
    if (!mp || member.consentStatus !== "authorized" || used.has(mp.id)) return [];
    used.add(mp.id);
    // Do not convert inferred/enrichment records into observed organizational signals.
    const safe = { ...mp, evidence: mp.evidence.filter(e => e.observationType !== "inferred" && e.sourceType !== "enrichment"), sources: mp.sources.filter(s => s.observationType !== "inferred" && s.type !== "enrichment") };
    return [{ member, mp, model: buildModel(safe) }];
  });
  const groups = new Map<string, CompanySignal>();
  const add = (section: string, p: CompanyProfile, c: Claim) => {
    if (!c.evidence.length) return;
    const key = `${section}:${c.key}`;
    const group = groups.get(key) ?? { key, label: c.label, people: [], evidenceCount: 0 };
    if (!group.people.some(r => r.memberId === p.member.id)) { group.people.push(reference(p, c)); group.evidenceCount += c.evidence.length; }
    groups.set(key, group);
  };
  for (const p of profiles) {
    const m = p.model;
    m.spectrum.forEach(d => {
      for (const [key, label] of [[d.leftKey, d.left], [d.rightKey, d.right]]) {
        const ev = [...d.claim.evidence, ...d.claim.contradicting].filter(e => e.signals.includes(key));
        add("Communication DNA", p, { ...d.claim, key, label, evidence: ev, confidence: scoreClaim(ev) });
      }
    });
    for (const [title, claims] of [
      ["Thinking architecture", m.thinking.map(x => x.claim)], ["Decision architecture", m.decisionTraits.map(x => ({ ...x.claim, key: `${x.claim.key}:${x.label}:${x.value}`, label: `${x.label}: ${x.value}` }))],
      ["Trust & proof", [...m.trust, ...m.proof].map(x => x.claim)], ["Leadership signals", m.leadership.map(x => x.claim)],
      ["Priorities", m.priorities], ["Change & risk", m.risk.map(x => x.claim)],
    ] as [string, Claim[]][]) claims.forEach(c => add(title, p, c));
    // Cited dossier interpretations remain distinctly labeled, never merged with keyword signals.
    for (const [title, traits] of [["Thinking architecture", m.thinkingInsights], ["Decision architecture", m.decisionInsights]] as const) {
      for (const t of traits) {
        const key = `${title}:dossier:${t.label.toLowerCase()}`;
        const g = groups.get(key) ?? { key, label: `${t.label} · cited interpretation`, people: [], evidenceCount: 0 };
        g.people.push({ memberId: p.member.id, name: p.member.name, mindprintId: p.mp.id, confidence: t.confidence, evidenceCount: t.evidence.length, sources: t.evidence.map(e => ({ id: e.sourceUrl, name: e.sourceUrl, url: e.sourceUrl })) });
        g.evidenceCount += t.evidence.length; groups.set(key, g);
      }
    }
  }
  const sections: CompanySection[] = ["Communication DNA", "Thinking architecture", "Decision architecture", "Trust & proof", "Leadership signals", "Priorities", "Change & risk"].map(title => ({ title, signals: [...groups.values()].filter(g => g.key.startsWith(title + ":")).sort((a,b) => b.people.length - a.people.length || b.evidenceCount - a.evidenceCount) }));
  const shared = [...groups.values()].filter(g => g.people.length > 1);
  const themes = new Map<string, { term: string; memberIds: string[]; count: number }>();
  for (const p of profiles) for (const t of p.model.attention.terms) {
    const row = themes.get(t.term) ?? { term: t.term, memberIds: [], count: 0 };
    if (!row.memberIds.includes(p.member.id)) row.memberIds.push(p.member.id);
    row.count += t.count; themes.set(t.term, row);
  }
  const coverage = profiles.flatMap(p => p.model.coverage).reduce<Record<string, number>>((out, c) => { out[c.category] = (out[c.category] ?? 0) + c.total; return out; }, {});
  const bridges: CompanyBridge[] = [];
  for (let i=0;i<profiles.length;i++) for(let j=i+1;j<profiles.length;j++) {
    const a=profiles[i], b=profiles[j];
    for (const d of a.model.spectrum) {
      const other = b.model.spectrum.find(x=>x.key===d.key);
      if (!other || !d.claim.evidence.length || !other.claim.evidence.length) continue;
      if (!((d.position < 45 && other.position > 55) || (d.position > 55 && other.position < 45))) continue;
      const reporting = a.member.reportsToMemberId === b.member.id || b.member.reportsToMemberId === a.member.id || (w.relationships??[]).some(l=>!l.deletedAt&&l.status==="confirmed"&&((l.fromMemberId===a.member.id&&l.toMemberId===b.member.id)||(l.toMemberId===a.member.id&&l.fromMemberId===b.member.id)));
      bridges.push({ id: `${a.member.id}:${b.member.id}:${d.key}`, memberIds: [a.member.id,b.member.id], dimension: d.claim.label, patterns: [d.position < 45 ? d.left : d.right, other.position <45 ? other.left : other.right], references: [reference(a,d.claim),reference(b,other.claim)], confirmedReportingLine: reporting,
        action: d.key === "length" ? "Use a one-paragraph decision summary with an optional detailed appendix; ask both people whether this reduces clarification." : d.key === "mode" ? "Pair one concrete example with supporting numbers; ask which evidence each person needs before deciding." : "Agree a shared brief: context, evidence, decision needed, owner and next step. Validate preferences directly before applying." });
    }
  }
  const linked = w.members.filter(m => byId.has(m.mindprintId ?? "")).length;
  const authorized = w.members.filter(m => m.consentStatus === "authorized").length;
  const watches: CompanyWatch[] = [];
  const watch = (x: CompanyWatch) => watches.push(x);
  if (!w.leaderMemberId && w.members.length) watch({id:"missing-leader",kind:"UNKNOWN",title:"Owner / leader not designated",why:"Decision ownership is not recorded. No central authority is inferred.",memberIds:w.members.map(m=>m.id),support:["Leader field is empty"],action:"Confirm the organizational owner and actual decision responsibilities.",metric:"Named decision owner for each workflow."});
  const direct = w.members.filter(m => m.reportsToMemberId === w.leaderMemberId && w.leaderMemberId);
  if (direct.length >= 2) watch({ id:"leader-dependency", kind:"HYPOTHESIS", title:"Leader-dependent coordination", why:"Multiple recorded reporting lines converge on the leader. If approvals also converge here, delays may queue at one decision point; reporting lines alone do not establish approval authority.", memberIds: direct.map(m=>m.id), support: direct.map(m=>`${m.name} reports to ${w.members.find(x=>x.id===w.leaderMemberId)?.name} · owner-entered structure`), action:"Confirm approval authority and name a delegate for routine decisions.", metric:"Track approval wait time and decisions requiring the leader for two weeks.", ownerMemberId:w.leaderMemberId });
  const gaps = w.members.filter(m=>!m.responsibilities?.trim());
  if(gaps.length) watch({id:"handoff-gaps",kind:"UNKNOWN",title:"Handoff ownership is undocumented",why:`${gaps.length} member(s) have no responsibility notes. Actual handoff ownership cannot be determined; this does not show poor performance.`,memberIds:gaps.map(m=>m.id),support:gaps.map(m=>`${m.name}: responsibility field empty`),action:"Record deliverables, acceptance criteria and receiving owner for each handoff.",metric:"Count handoffs with named accountable and receiving owners.",ownerMemberId:w.leaderMemberId});
  const missing = w.members.filter(m=>!byId.has(m.mindprintId??""));
  if(missing.length) watch({id:"missing-scans",kind:"VERIFIED OBSERVATION",title:"Incomplete scan coverage",why:`${missing.length} of ${w.members.length} members have no available linked scan. Company patterns cannot represent these members.`,memberIds:missing.map(m=>m.id),support:missing.map(m=>`${m.name}: no available linked Mindprint`),action:"Request authorization and add relevant professional communication evidence; do not assume unscanned members share observed patterns.",metric:"Count authorized profiles with evidence, not merely saved scans.",ownerMemberId:w.leaderMemberId});
  const unassigned = w.members.filter(m=>m.id!==w.leaderMemberId&&!m.reportsToMemberId);
  if(unassigned.length) watch({id:"structure-gaps",kind:"UNKNOWN",title:"Reporting structure incomplete",why:"Some members are not connected to the designated leader. No reporting relationships are inferred.",memberIds:unassigned.map(m=>m.id),support:unassigned.map(m=>`${m.name}: reporting manager not recorded`),action:"Confirm the actual reporting manager or record this person as an independent contributor.",metric:"Review and confirm every recorded reporting line.",ownerMemberId:w.leaderMemberId});
  for(const b of bridges.filter(b=>b.confirmedReportingLine)) watch({id:`bridge:${b.id}`,kind:"HYPOTHESIS",title:`Different documented patterns: ${b.dimension}`,why:"Distinct communication samples suggest different preferences within a recorded reporting pair. If these preferences also apply at work, brief format may need adjustment. This is not a compatibility rating.",memberIds:b.memberIds,support:b.references.map((r,i)=>`${r.name}: ${b.patterns[i]} · ${r.evidenceCount} records · confidence ${r.confidence} · ${r.evidenceIds?.join(", ")||"cited interpretation"} · ${r.sources.map(s=>s.name).join(", ")}`),action:b.action,metric:"Track clarification rounds on the next three shared briefs.",ownerMemberId:b.memberIds[0]});
  return { profiles, sections, shared, themes:[...themes.values()].filter(t=>t.memberIds.length>1).sort((a,b)=>b.memberIds.length-a.memberIds.length), coverage, bridges, watches, linked, authorized, included:profiles.length, evidenced:profiles.filter(p=>p.model.evidenceCount>0).length, evidenceCount:profiles.reduce((n,p)=>n+p.model.evidenceCount,0), departments:[...new Set(w.members.map(m=>m.department.trim()).filter(Boolean))],
    blindSpots:["Public professional writing is not a record of internal performance, decision authority or private behavior.","Patterns describe only authorized, linked profiles; unrepresented departments may differ.","No calibrated company confidence or outcome probability is available. Per-person confidence remains attached to each cited signal.","Responsibility notes and reporting lines are owner-entered observations, not independently verified workplace facts."] };
}
export type CompanyIntelligence = ReturnType<typeof deriveCompany>;
export function companyReport(w: CompanyWorkspace, d: CompanyIntelligence): string {
  return [`# ${w.name} — Company Mindprint`, `Generated ${new Date().toISOString()}`, w.description ?? "", `Coverage: ${d.evidenced}/${w.members.length} members with authorized evidence; ${d.evidenceCount} evidence records. ${d.departments.length} recorded departments.`, "Evidence-backed professional hypotheses, not employee rankings or a definitive company personality.",
    "\n## Recorded organizational structure", ...w.members.map(m=>`- ${m.name} (${m.role || "Role not recorded"}, ${m.department || "Department not recorded"}); reports to: ${w.members.find(x=>x.id===m.reportsToMemberId)?.name ?? (m.id===w.leaderMemberId?"Leader / root":"Not recorded")}. Report inclusion: ${m.consentStatus}.`),
    ...d.sections.flatMap(s=>[`\n## ${s.title}`, ...(s.signals.length?s.signals.map(g=>`- ${g.label}: observed in ${g.people.length} authorized profile(s); ${g.evidenceCount} supporting records.\n${g.people.map(r=>`  - ${r.name}: confidence ${r.confidence}; ${r.evidenceCount} records; evidence IDs: ${r.evidenceIds?.join(", ")||"cited interpretation"}; sources: ${r.sources.map(s=>s.url??s.name).join("; ")}`).join("\n")}`):["Not yet supported by authorized evidence."])]),
    "\n## Attention / shared themes", ...d.themes.map(t=>`- ${t.term}: ${t.memberIds.length} profiles, ${t.count} textual occurrences.`),
    "\n## Language by person", ...d.profiles.filter(p=>p.model.evidenceCount).map(p=>`- ${p.member.name}: ${p.model.language.avgSentenceLength} words per sentence; ${p.model.language.numbersRate}% of sampled sentences contain numbers. Descriptive text metrics, not ability scores.`),
    "\n## Conditional watch items",...d.watches.map(x=>`### ${x.kind}: ${x.title}\n${x.why}\nSupport: ${x.support.join("; ")}\nNext action: ${x.action}\nValidate: ${x.metric}`),
    "\n## Bridge guidance (not compatibility)", ...d.bridges.map(b=>`${b.references.map(r=>r.name).join(" / ")}: ${b.patterns.join(" / ")} — ${b.action}`),
    "\n## Action plan",...w.actions.map(a=>`- [${a.status}] ${a.title}; owner: ${w.members.find(m=>m.id===a.ownerMemberId)?.name??"Unassigned"}; metric: ${a.metric??"Not set"}; note: ${a.note??""}`),
    "\n## Blind spots",...d.blindSpots.map(x=>`- ${x}`)].join("\n");
}
