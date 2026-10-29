import type { CompanyWorkspace, CompanyMember, Mindprint } from "./types";
import { buildModel, type Model } from "./model";

export interface MemberModel { member: CompanyMember; mindprint: Mindprint; model: Model }
export interface CompanySignal { label: string; people: string[]; records: number; kind: "thinking" | "trust" | "leadership" | "communication"; }
export interface CompanyWatch { title: string; detail: string; evidence: string; action: string; level: "observed" | "hypothesis" | "unknown" }
export interface CompanySummary {
  total: number; authorized: number; scanned: number; covered: number; departments: string[];
  entries: MemberModel[]; signals: CompanySignal[]; watch: CompanyWatch[];
}
export function summarizeCompany(company: CompanyWorkspace, scans: Mindprint[]): CompanySummary {
  const active = (company.members || []).filter(m => m.consent === "authorized");
  const byId = new Map(scans.filter(m => !m.demo).map(m => [m.id, m]));
  const entries = active.flatMap(member => {
    const mindprint = member.mindprintId ? byId.get(member.mindprintId) : undefined;
    return mindprint ? [{ member, mindprint, model: buildModel(mindprint) }] : [];
  });
  const signals: CompanySignal[] = [];
  const types = ["thinking", "trust", "leadership"] as const;
  for (const kind of types) {
    const grouped = new Map<string, { label: string; people: Set<string>; records: number }>();
    for (const entry of entries) for (const dimension of entry.model[kind]) {
      if (!dimension.claim.evidence.length) continue;
      const row = grouped.get(dimension.key) || { label: dimension.label, people: new Set<string>(), records: 0 };
      row.people.add(entry.member.name); row.records += dimension.claim.evidence.length;
      grouped.set(dimension.key, row);
    }
    for (const row of grouped.values()) signals.push({label: row.label, kind, people: [...row.people], records: row.records});
  }
  const communication = new Map<string, { people: Set<string>; count: number }>();
  for (const entry of entries) for (const dimension of entry.model.spectrum) {
    if (!dimension.claim.evidence.length) continue;
    const leaning = dimension.position < 45 ? dimension.left : dimension.position > 55 ? dimension.right : "Mixed";
    const key = dimension.key + ": " + leaning;
    const row = communication.get(key) || {people: new Set<string>(), count: 0};
    row.people.add(entry.member.name); row.count += dimension.claim.evidence.length;
    communication.set(key, row);
  }
  for (const [label, data] of communication) signals.push({ label, people: [...data.people], records: data.count, kind: "communication" });
  signals.sort((a,b)=> b.people.length-a.people.length || b.records-a.records);
  const watch: CompanyWatch[] = [];
  if (!company.leaderMemberId || !company.members.some(m=>m.id===company.leaderMemberId))
    watch.push({title:"Leader not assigned", detail:"The company record has no designated leader.", evidence:"Company setup", action:"Select an owner or leader.", level:"observed"});
  const missing = company.members.filter(m=>m.consent!=="authorized" || !m.mindprintId || !byId.has(m.mindprintId));
  if (missing.length) watch.push({title:"Limited assessment coverage", detail:missing.length+" member(s) are not included in the company evidence model.", evidence:"Saved membership and permission states", action:"Request permission and attach existing or new scans.", level:"observed"});
  const orphaned=company.members.filter(m=>m.reportsToId && !company.members.some(x=>x.id===m.reportsToId));
  if(orphaned.length)watch.push({title:"Reporting line needs review",detail:orphaned.length+" member(s) reference a missing manager.",evidence:"Owner-entered organization structure",action:"Correct reporting relationships.",level:"observed"});
  const leaderReports=company.leaderMemberId
    ? company.members.filter(m=>m.reportsToId===company.leaderMemberId).length
    : 0;
  if (leaderReports>=5) watch.push({title:"Possible leader approval bottleneck",detail:leaderReports+" people directly report to the leader. The structure may warrant a decision-rights review; no bottleneck is confirmed.",evidence:"Owner-entered reporting lines",action:"Check approval turnaround and delegate decisions where appropriate.",level:"hypothesis"});
  if(entries.length>=2) {
    const conflicts=entries.flatMap((a,i)=>entries.slice(i+1).flatMap(b=>a.model.spectrum.flatMap(dim=>{
      const counterpart=b.model.spectrum.find(s=>s.key===dim.key);
      if(!counterpart || !dim.claim.evidence.length || !counterpart.claim.evidence.length || Math.abs(dim.position-counterpart.position)<55)return [];
      return [{a:a.member.name,b:b.member.name,dim:dim.key}];
    })));
    if(conflicts.length)watch.push({title:"Different observed communication approaches",detail:conflicts.length+" contrasting communication dimensions were found across profile pairs. Difference is not a relationship problem.",evidence:"Cited communication signals from linked Mindprints",action:"Agree on communication formats and verify preferences directly.",level:"hypothesis"});
  }
  if(!entries.length)watch.push({title:"No usable evidence yet",detail:"Company analysis requires at least one authorized member with a saved Mindprint.",evidence:"No linked, permitted scan",action:"Choose the leader's Mindprint, then add consenting staff.",level:"unknown"});
  return {total:company.members.length,authorized:active.length,scanned:company.members.filter(m=>m.mindprintId&&byId.has(m.mindprintId)).length,covered:entries.length,departments:[...new Set(company.members.map(m=>m.department).filter(Boolean))],entries,signals,watch};
}
