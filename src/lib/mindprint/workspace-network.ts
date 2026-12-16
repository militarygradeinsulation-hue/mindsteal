import type { AppState, Mindprint } from "./types";
import { getPersonGoldenReportLinks } from "./person-golden-reports";
import { buildLifeTrail } from "./life-trail";
import { chartDate } from "./date-reconstruction";

export type NetworkSection = "research" | "understand" | "apply" | "workspace";
export type NetworkItem = { label: string; detail?: string; href: string };
export type NetworkModule = { id: string; label: string; section: NetworkSection; scope: "profile" | "workspace"; metric: string; count?: number; summary: string; href: string; items: NetworkItem[] };
export const NETWORK_SECTIONS: { id: NetworkSection; label: string; color: string }[] = [
  { id: "research", label: "Research & sources", color: "#62d8ff" },
  { id: "understand", label: "Understand & connect", color: "#ac9bff" },
  { id: "apply", label: "Decide & act", color: "#ffac67" },
  { id: "workspace", label: "Workspace operations", color: "#70e0b4" },
];
const param = (path: string, key: string, value?: string) => value ? path + "?" + new URLSearchParams({ [key]: value }).toString() : path;
const profile = (id: string, view?: string) => param("/mindprints/" + encodeURIComponent(id), "view", view);
const report = (id: string) => "/reports/" + encodeURIComponent(id);
const realCompany = (v?: string) => !!v?.trim() && !/^(?:unknown|not provided|not established|n\/a|none|—)$/i.test(v.trim());
const plural = (n: number, label: string) => n + " " + label + (n === 1 ? "" : "s");

/** Only explicit route parameters establish the selected person. No name or company inference. */
export function networkRouteFocus(path: string, search: string): string | undefined {
  const direct = /^\/(?:mindprints|godseye)\/([^/]+)\/?$/.exec(path);
  if (direct) { try { return decodeURIComponent(direct[1]); } catch { return undefined; } }
  const params = new URLSearchParams(search);
  if (path === "/compare" && !params.has("company")) {
    const ids = params.get("ids")?.split(",").filter(Boolean) ?? [];
    return ids.length === 1 ? ids[0] : undefined;
  }
  if (path === "/scan") return params.get("existing") || undefined;
  if (["/prep", "/messages", "/simulator", "/evidence", "/reports", "/map", "/council"].includes(path)) return params.get("mp") || undefined;
  return undefined;
}

/** The graph is a projection of the existing private vault, never a second copy of its records.
 * Server-only tools are explicit workspace operations, not invented person connections. */
export function buildWorkspaceNetwork(state: AppState, focusId: string, isOwner: boolean): { person?: Mindprint; modules: NetworkModule[] } {
  const people = state.mindprints.filter(p => !p.demo);
  const person = people.find(p => p.id === focusId);
  const selected = person ? [person] : people;
  const selectedIds = new Set(selected.map(p => p.id));
  const id = person?.id;
  const purl = id ? profile(id) : "/mindprints";
  const brain = id ? "/godseye/" + encodeURIComponent(id) : "/mindprints";
  const scoped = id ? "profile" : "workspace";
  const linkedWorkspaces = state.companyWorkspaces.filter(w => !w.deletedAt && (!id || w.members.some(m => m.mindprintId === id && m.consentStatus === "authorized")));
  const allWorkspaces = state.companyWorkspaces.filter(w => !w.deletedAt);
  const linkedGolden = new Map(selected.flatMap(p => getPersonGoldenReportLinks(p, allWorkspaces).map(x => [x.report.id, { ...x, personId: p.id }] as const)));
  if (!id) for (const w of allWorkspaces) for (const r of w.goldenReports ?? []) if (!r.deletedAt && !linkedGolden.has(r.id)) linkedGolden.set(r.id, {report:r, workspaceName:w.name, personId:""});
  const reports = state.reports.filter(r => selectedIds.has(r.mindprintId)).sort((a,b) => b.createdAt.localeCompare(a.createdAt));
  const reminders = state.reminders.filter(r => selectedIds.has(r.mindprintId)).sort((a,b) => a.at.localeCompare(b.at));
  const queue = state.queue.filter(q => !id || q.mindprintId === id);
  const explicit = state.relationships.filter(r => id ? r.fromId === "p:" + id || r.toId === "p:" + id : [r.fromId,r.toId].some(k => k.startsWith("p:") && selectedIds.has(k.slice(2))));
  const evidence = selected.reduce((sum,p) => sum + p.evidence.length, 0);
  const sources = selected.reduce((sum,p) => sum + p.sources.length, 0);
  const moments = person ? buildLifeTrail(person, state.trailNotes ?? []).filter(m => m.origin !== "Private entry") : [];
  const placed = moments.filter(m => !!chartDate(m));
  const reviews = selected.reduce((sum,p) => sum + (p.predictionOutcomes?.length ?? 0), 0);
  const companies = [...new Set(selected.map(p => p.subject.company).filter(realCompany))];
  const councilNotes = state.councilMemories.filter(m => !m.deletedAt);
  const studioDrafts = state.resumeStudio?.drafts.filter(d => !d.deletedAt) ?? [];
  const notes = state.memories.filter(m => selectedIds.has(m.mindprintId));
  const personName = (pid: string) => people.find(p => p.id === pid)?.subject.name ?? "Saved profile";
  const relationName = (endpoint: string) => endpoint.startsWith("p:") ? personName(endpoint.slice(2)) : endpoint.startsWith("c:") ? endpoint.slice(2) : "Recorded endpoint";
  const modules: NetworkModule[] = [];
  const add = (node: Omit<NetworkModule,"scope"|"items"> & {scope?: NetworkModule["scope"]; items?: NetworkItem[]}) => modules.push({ ...node, scope: node.scope ?? scoped, items: node.items ?? [] });
  add({id:"overview", label:"Overview", section:"workspace", scope:"workspace", metric:plural(people.length,"profile"), count:people.length, summary:"Workspace-wide research coverage and saved profiles.", href:"/overview"});
  add({id:"scan",label:"New Scan", section:"research",metric:id ? plural(sources,"saved source") : plural(queue.length,"queue item"),count:id ? sources : queue.length,summary:id ? "Add sources to this existing Mindprint. Analysis and visuals update from the saved profile." : "Start research or resume a queued scan.",href:param("/scan","existing",id), items:queue.slice(0,5).map(q=>({label:q.status.replaceAll("_"," "),detail:q.createdAt.slice(0,10),href:q.mindprintId && selectedIds.has(q.mindprintId) ? param("/scan","existing",q.mindprintId) : "/scan"}))});
  add({id:"leads",label:"Public Leads",section:"research",scope:"workspace",metric:"Public intake",summary:"Review submitted leads separately. A lead is not linked to a Mindprint without an explicit saved identity.",href:"/leads"});
  add({id:"mindprints",label:"Mindprints",section:"research",metric:id ? plural(sources,"source") : plural(people.length,"profile"),count:id ? sources : people.length,summary:"The original saved profile is the shared record used by the brain, reports, and tools.",href:purl,items:selected.slice(0,5).map(p=>({label:p.subject.name,detail:p.subject.company,href:profile(p.id)}))});
  add({id:"evidence",label:"Evidence",section:"research",metric:plural(evidence,"saved record"),count:evidence,summary:"Inspect the original source ledger. Saved records are not automatically verified conclusions.",href:param("/evidence","mp",id),items:person ? person.sources.slice(0,5).map(s=>({label:s.name,detail:s.type.replaceAll("_"," "),href:param("/evidence","mp",id)})) : []});
  add({id:"brain",label:"Omni View Brain",section:"understand",metric:id ? plural(evidence,"saved record") : "Select a person",count:id ? evidence : undefined,summary:"Open the existing animated brain for the selected person's documented records and identity lock.",href:brain,items:id ? [{label:"Identity lock",href:param(brain,"screen","lock")},{label:"Spatial intelligence / 3D",href:profile(id,"intelligence")},{label:"Omni View rehearsal",href:param(brain,"screen","rehearse")},{label:"Hypothesis lab",href:param(brain,"screen","lab")},{label:"Inner monologue / Voice",href:param(brain,"screen","voice")},{label:"Mirror your draft",href:param(brain,"screen","mirror")},{label:"Emotional tide",href:param(brain,"screen","tide")}] : []});
  add({id:"trail",label:"Life Trail / 4D",section:"understand",metric:id ? placed.length + "/" + moments.length + " placed" : "Select a person", count:id ? placed.length : undefined,summary:"The existing interactive timeline uses source-supported dates. Private notes are not previewed here; unresolved records are not assigned invented dates.",href:id?profile(id,"trail"):purl,items:placed.slice(0,5).map(m=>({label:m.title,detail:(m.dateResolution?.kind==="said-on"?"Published / said ":"")+String(chartDate(m)),href:id?profile(id,"trail"):purl}))});
  add({id:"visual",label:"Visual Intelligence",section:"understand",metric:id ? plural(evidence,"saved record") : plural(people.length,"profile"),count:id ? evidence : people.length,summary:"Explore profiles and compare cited evidence in the existing visual intelligence workspace.",href:param("/compare","ids",id)+(id?"&":"?")+"panel=visuals"});
  add({id:"map",label:"Relationship Map",section:"understand",metric:plural(explicit.length,"recorded link"),count:explicit.length,summary:"User-recorded connections only. Similar evidence does not establish acquaintance.",href:param("/map","mp",id),items:explicit.slice(0,5).map(r=>({label:relationName(r.fromId)+" → "+relationName(r.toId),detail:r.type+" · "+r.status,href:param("/map","mp",id)}))});
  add({id:"accounts",label:"Accounts",section:"understand",metric:plural(companies.length,"recorded company"),count:companies.length,summary:"Professional affiliations from saved profiles, not inferred relationships.",href:person && realCompany(person.subject.company)?"/accounts/"+encodeURIComponent(person.subject.company):"/accounts",items:companies.slice(0,5).map(c=>({label:c,href:"/accounts/"+encodeURIComponent(c)}))});
  add({id:"companies",label:"Company Mindprint",section:"understand",metric:plural(linkedWorkspaces.length,id?"authorized workspace":"workspace"),count:linkedWorkspaces.length,summary:id?"Only explicitly authorized company report links are included.":"Open company workspaces, team membership and recorded decisions.",href:linkedWorkspaces.length===1?param("/companies","workspace",linkedWorkspaces[0].id):"/companies",items:linkedWorkspaces.slice(0,5).map(w=>({label:w.name,detail:plural(w.members.filter(m=>m.consentStatus==="authorized").length,"authorized member"),href:param("/companies","workspace",w.id)}))});
  add({id:"golden",label:"Golden Report Library",section:"research",metric:plural(linkedGolden.size,"linked report"),count:linkedGolden.size,summary:"Only linked, non-deleted Golden Reports are counted. Open the library to find and connect additional reports by verified identity.",href:"/golden-library",items:[...linkedGolden.values()].slice(0,5).map(x=>({label:x.report.title,detail:x.workspaceName ?? "Attached to profile",href:x.personId?profile(x.personId)+"#mindprint-linked-golden":"/golden-library"}))});
  add({id:"reports",label:"Reports",section:"apply",metric:plural(reports.length,"saved version"),count:reports.length,summary:"Report versions belong to the same saved Mindprint. Open a version or generate another from its evidence.",href:param("/reports","mp",id),items:reports.slice(0,5).map(r=>({label:personName(r.mindprintId)+" · v"+r.version,detail:(r.format??"full")+" · "+r.createdAt.slice(0,10),href:report(r.id)}))});
  add({id:"prep",label:"Meeting Prep",section:"apply",metric:plural(reminders.length,"saved reminder"),count:reminders.length,summary:"Build a brief from this person's saved profile. Reminder updates appear here.",href:param("/prep","mp",id),items:reminders.slice(0,5).map(r=>({label:r.title,detail:r.at.slice(0,10),href:param("/prep","mp",r.mindprintId)}))});
  add({id:"messages",label:"Message Lab",section:"apply",metric:id?"Selected recipient":"Choose recipient",summary:"Adapt structure and framing using the selected profile's evidence; messages are not sent automatically.",href:param("/messages","mp",id)});
  add({id:"simulator",label:"Simulator",section:"apply",metric:plural(reviews,"logged outcome"),count:reviews,summary:"Rehearse with the selected evidence model. Logged prediction outcomes remain observations, not proven predictions.",href:param("/simulator","mp",id)});
  add({id:"council",label:"Intelligence Council",section:"apply",metric:id?"Selected perspective":plural(councilNotes.length,"workspace memory"), count:id?undefined:councilNotes.length,summary:id?"Open a council with the selected profile as an evidence-based simulated perspective. No conversation or AI call starts automatically.":"Brainstorm with chosen simulated perspectives. Workspace memories are user context, not evidence.",href:param("/council","mp",id)});
  add({id:"reply",label:"Reply in My Voice",section:"apply",scope:"workspace",metric:"Owner voice",summary:"Draft in your own voice. The selected person's voice or private profile is not used as yours.",href:"/reply"});
  add({id:"resume",label:"Resume Style Studio",section:"apply",scope:"workspace",metric:plural(studioDrafts.length,"studio draft"),count:studioDrafts.length,summary:"The studio is your independent writing workspace. A profile résumé is available separately from the selected Mindprint.",href:"/resume-studio",items:id?[{label:"Open selected profile résumé",detail:person?.resumeDraft?"Saved draft available":"Create from cited records",href:profile(id,"resume")}]:[]});
  if (isOwner) add({id:"campaigns",label:"Campaign Studio",section:"workspace",scope:"workspace",metric:"Approved audiences",summary:"Prepare and review campaigns in their own permissioned workspace. Selecting a person never enrolls or sends to them.",href:"/campaigns"});
  add({id:"integrations",label:"Integrations",section:"workspace",scope:"workspace",metric:plural(state.integrations.length,"configured option"),count:state.integrations.length,summary:"Open connector settings and on-demand diagnostics. Network display never triggers a paid provider check.",href:"/integrations"});
  add({id:"settings",label:"Settings",section:"workspace",scope:"workspace",metric:plural(state.lenses.length,"saved lens"),count:state.lenses.length,summary:"Workspace context, saved lenses, preferences and backup export.",href:"/settings"});
  if (id) add({id:"memory",label:"Ask Mindprint memory",section:"understand",metric:plural(notes.length,"conversation note"),count:notes.length,summary:"Conversation memory is user context, not evidence about the person.",href:purl});
  return {person, modules};
}
