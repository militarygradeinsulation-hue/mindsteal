import { describe, expect, it } from "vitest";
import type { Mindprint, ResumeDraft } from "./types";
import { SEED_STATE } from "./seed";
import { activeProfileResumes, createResumeVersions, deleteResumeVersions, editResumeVersions, mergeProfileResumes, migrateProfileResumes } from "./resume-library";
import { hydrateSavedState, mergeSavedState, reconcileOwnerVault } from "./state-persistence";
import { applyVaultDelta, buildVaultDelta, validateVaultDelta } from "./vault-delta";
import { RESUME_TEMPLATES } from "./resume-templates";
import { resumePdfFile, styledResumeHtml } from "./profile-resume-export";
const now="2026-12-15T10:00:00.000Z", later="2026-12-16T10:00:00.000Z", future="2026-12-17T10:00:00.000Z";
const draft: ResumeDraft={origin:"records",text:"Alex Morgan\nEngineer\nSUMMARY\nVerified skills.",updatedAt:now,refs:[],checks:[]};
const person=(id:string,resumeDraft?:ResumeDraft)=>({id,subject:{name:"Alex Morgan"},resumeDraft,demo:false}) as Mindprint;
const versions=()=>{let n=0;return createResumeVersions([],"a",draft,["classic","executive","modern"],"Engineering",now,()=>"rv_"+(++n));};
describe("person résumé library",()=>{
  it("creates all requested styles independently and prevents overwritten or duplicated versions",()=>{
    const rows=versions();
    expect(rows.map(r=>r.templateId)).toEqual(["classic","executive","modern"]);
    expect(new Set(rows.map(r=>r.id)).size).toBe(3);
    expect(activeProfileResumes(rows,"b")).toHaveLength(0);
    const next=editResumeVersions(rows,"a",[{id:rows[0].id,title:"Lead engineer",templateId:"technical",text:"Edited"},{id:rows[2].id,title:"Manager",templateId:"minimal",text:"Second edit"}],later);
    expect(next.map(r=>r.draft?.text)).toEqual(["Edited",draft.text,"Second edit"]);
    expect(next[1]).toEqual(rows[1]);
    expect(()=>editResumeVersions(rows,"b",[{id:rows[0].id,title:"Other",templateId:"classic",text:"Wrong person"}],later)).toThrow();
  });
  it("deletes multiple selected versions for one person, strips private content and rejects stale resurrection",()=>{
    const rows=versions(), removed=deleteResumeVersions(rows,"a",[rows[0].id,rows[2].id],later);
    expect(activeProfileResumes(removed,"a").map(r=>r.id)).toEqual([rows[1].id]);
    expect(removed[0].draft).toBeUndefined();
    expect(removed[0].title).toBe("");
    const stale=editResumeVersions(rows,"a",[{id:rows[0].id,title:"Stale",templateId:"classic",text:"Old copy"}],future);
    expect(activeProfileResumes(mergeProfileResumes(removed,stale),"a")).toHaveLength(1);
    expect(deleteResumeVersions(rows,"b",[rows[0].id],later)).toEqual(rows);
  });
  it("migrates a legacy résumé once, clears the old slot, isolates owners, and retains deletion across sync",()=>{
    const legacy={...SEED_STATE,mindprints:[person("a",draft),person("b")]};
    const hydrated=hydrateSavedState(legacy);
    expect(hydrated.mindprints[0].resumeDraft).toBeUndefined();
    const rows=hydrated.profileResumes!;
    expect(rows).toHaveLength(1);
    expect(migrateProfileResumes(rows,legacy.mindprints)).toEqual(rows);
    const deleted={...hydrated,profileResumes:deleteResumeVersions(rows,"a",[rows[0].id],later)};
    expect(activeProfileResumes(mergeSavedState(legacy,deleted).profileResumes,"a")).toHaveLength(0);
    expect(reconcileOwnerVault(null,hydrated,"first","second").profileResumes).toEqual([]);
  });
  it("merges independent version edits as separate cloud rows",()=>{
    const rows=versions(), initial={profileResumes:rows};
    const left={profileResumes:editResumeVersions(rows,"a",[{id:rows[0].id,title:"Left",templateId:"classic",text:"Left"}],later)};
    const right={profileResumes:editResumeVersions(rows,"a",[{id:rows[1].id,title:"Right",templateId:"modern",text:"Right"}],later)};
    const delta=validateVaultDelta(JSON.parse(JSON.stringify(buildVaultDelta(initial,left))));
    expect(delta.lists[0].edits).toHaveLength(1);
    const result=applyVaultDelta(right,delta) as typeof initial;
    expect(result.profileResumes.map(r=>r.title)).toEqual(["Left","Right",rows[2].title]);
  });
  it("preserves literal text in every design and changes the actual PDF style",async()=>{
    const text=draft.text+"\n<script>alert(1)</script>";
    for(const template of RESUME_TEMPLATES){
      const html=styledResumeHtml(text,template.id);
      expect(html).toContain(template.accent);
      expect(html).toContain("&lt;script&gt;");
      expect(html).not.toContain("<script>");
    }
    const classic=await resumePdfFile(draft.text,"Alex","classic").text();
    const executive=await resumePdfFile(draft.text,"Alex","executive").text();
    expect(classic).toContain("/BaseFont /Helvetica");
    expect(executive).toContain("/BaseFont /Times-Roman");
    expect(classic).not.toEqual(executive);
  });
});
