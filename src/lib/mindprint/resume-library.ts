import type { Mindprint, ResumeDraft } from "./types";
import { sanitizeResumeDraft } from "./resume-draft";
import { templateId, resumeTemplate, type ResumeTemplateId } from "./resume-templates";

export type ProfileResumeVersion = {
  id: string; mindprintId: string; title: string; templateId: ResumeTemplateId;
  createdAt: string; updatedAt: string; draft?: ResumeDraft; deletedAt?: string;
};
export type ResumeVersionEdit = { id: string; title: string; templateId: ResumeTemplateId; text: string };
export const MAX_RESUME_VERSIONS = 40;
const cleanTitle = (v: unknown) => typeof v === "string" ? v.replace(/\s+/g," ").trim().slice(0,120) : "";
const at = (v: unknown) => typeof v==="string" && Number.isFinite(Date.parse(v)) ? new Date(v).toISOString() : undefined;
const validId = (v: unknown): v is string => typeof v==="string" && v.length>0 && v.length<=512 && !/[\u0000-\u001f]/.test(v);
const legacyId = (id: string) => "legacy-resume:"+id;

function sanitizeVersion(raw: unknown): ProfileResumeVersion | null {
  if(!raw||typeof raw!=="object")return null;
  const x=raw as Record<string,unknown>;
  if(!validId(x.id)||!validId(x.mindprintId)||!at(x.updatedAt))return null;
  const deletedAt=at(x.deletedAt), draft=sanitizeResumeDraft(x.draft);
  if(!deletedAt&&!draft)return null;
  // Deleted rows keep only the identity and timestamps; not the resume text.
  return {id:x.id,mindprintId:x.mindprintId,title:deletedAt?"":cleanTitle(x.title)||"Résumé",
    templateId:templateId(x.templateId),createdAt:at(x.createdAt)??at(x.updatedAt)!,updatedAt:at(x.updatedAt)!,
    ...(deletedAt?{deletedAt}:{draft})};
}
export function mergeProfileResumes(...collections: unknown[]): ProfileResumeVersion[] {
  const rows=new Map<string,ProfileResumeVersion>();
  for(const collection of collections) {
    if(!Array.isArray(collection))continue;
    for(const item of collection){
      const row=sanitizeVersion(item);if(!row)continue;
      const old=rows.get(row.id);
      if(old&&old.mindprintId!==row.mindprintId)continue;
      if(!old||(!!row.deletedAt&&!old.deletedAt)||
        (Boolean(row.deletedAt)===Boolean(old.deletedAt)&&row.updatedAt>=old.updatedAt))rows.set(row.id,row);
    }
  }
  return [...rows.values()];
}
/** Idempotent legacy migration. A tombstone blocks the old slot on a stale device. */
export function migrateProfileResumes(raw: unknown, people: Mindprint[]): ProfileResumeVersion[] {
  const ids=new Set(people.filter(p=>!p.demo).map(p=>p.id));
  const rows=mergeProfileResumes(raw).filter(r=>ids.has(r.mindprintId));
  const known=new Set(rows.map(r=>r.id));
  for(const p of people){
    if(p.demo||known.has(legacyId(p.id)))continue;
    const draft=sanitizeResumeDraft(p.resumeDraft);
    if(draft)rows.push({id:legacyId(p.id),mindprintId:p.id,title:"Original résumé",templateId:"classic",createdAt:draft.generatedAt??draft.updatedAt,updatedAt:draft.updatedAt,draft});
  }
  return rows;
}
export const activeProfileResumes = (rows: ProfileResumeVersion[] | undefined, mindprintId: string) =>
  (rows??[]).filter(r=>r.mindprintId===mindprintId&&!r.deletedAt&&r.draft).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
export function createResumeVersions(rows: ProfileResumeVersion[], personId: string, draft: ResumeDraft, templates: ResumeTemplateId[], title: string, now: string, makeId: () => string): ProfileResumeVersion[] {
  const safe=sanitizeResumeDraft(draft);
  if(!safe||!validId(personId))throw new Error("Enter résumé text first.");
  const styles=[...new Set(templates.map(templateId))];
  if(!styles.length)throw new Error("Select at least one template.");
  if(activeProfileResumes(rows,personId).length+styles.length>MAX_RESUME_VERSIONS)throw new Error("This person has reached the "+MAX_RESUME_VERSIONS+" résumé limit. Delete a version first.");
  const base=cleanTitle(title);
  return styles.map(style=>({id:makeId(),mindprintId:personId,title:cleanTitle(base ? base+(styles.length>1?" · "+resumeTemplate(style).name:"") : resumeTemplate(style).name),templateId:style,createdAt:now,updatedAt:now,draft:{...safe,updatedAt:now}}));
}
/** Atomic, person-scoped edits. Never change IDs or attach a draft to a different person. */
export function editResumeVersions(rows: ProfileResumeVersion[], personId: string, edits: ResumeVersionEdit[], now: string): ProfileResumeVersion[] {
  const changes=new Map(edits.map(e=>[e.id,e]));
  for(const e of changes.values()){
    if(!rows.some(r=>r.id===e.id&&r.mindprintId===personId&&!r.deletedAt&&r.draft))throw new Error("A selected version is no longer available.");
    if(!e.text.trim())throw new Error("Résumé text cannot be empty. Delete the version instead.");
    if(!cleanTitle(e.title))throw new Error("Give each version a name.");
  }
  return rows.map(r=>{
    const e=changes.get(r.id);if(!e||r.mindprintId!==personId||!r.draft||r.deletedAt)return r;
    const text=e.text.slice(0,30000), style=templateId(e.templateId), title=cleanTitle(e.title);
    if(text===r.draft.text&&style===r.templateId&&title===r.title)return r;
    return {...r,title,templateId:style,updatedAt:now,draft:{...r.draft,text,updatedAt:now,...(text!==r.draft.text?{editedAt:now}:{})}};
  });
}
export function deleteResumeVersions(rows: ProfileResumeVersion[], personId: string, ids: string[], now: string): ProfileResumeVersion[] {
  const selected=new Set(ids);
  return rows.map(r=>r.mindprintId===personId&&selected.has(r.id)&&!r.deletedAt ?
    {id:r.id,mindprintId:r.mindprintId,title:"",templateId:r.templateId,createdAt:r.createdAt,updatedAt:now,deletedAt:now} : r);
}
