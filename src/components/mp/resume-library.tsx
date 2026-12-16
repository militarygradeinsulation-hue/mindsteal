import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Check, Copy, Download, FileText, LayoutTemplate, Plus, Printer, Sparkles, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import type { Mindprint, ResumeDraft } from "@/lib/mindprint/types";
import { getState, getSyncedVaultOwner, setState, useStore } from "@/lib/mindprint/store";
import { readGateToken } from "@/lib/gate-client";
import { buildResume } from "@/lib/mindprint/profile-resume";
import { sanitizeResumeDraft } from "@/lib/mindprint/resume-draft";
import { activeProfileResumes, createResumeVersions, deleteResumeVersions, editResumeVersions, MAX_RESUME_VERSIONS, migrateProfileResumes, type ResumeVersionEdit } from "@/lib/mindprint/resume-library";
import { RESUME_TEMPLATES, resumeTemplate, templateFont, type ResumeTemplateId } from "@/lib/mindprint/resume-templates";
import { downloadResumeFile, printResume, resumeBlocks, resumeFileName, resumePdfFile, resumeWordFile } from "@/lib/mindprint/profile-resume-export";
import { supportsResumePdf } from "@/lib/mindprint/report-mobile-export";
import "./resume-library.css";

const newId = () => "rv_"+crypto.randomUUID();
const errorText = (e:unknown) => e instanceof Error ? e.message : "The résumé operation failed.";
const time = () => new Date().toISOString();
const date = (v:string) => new Date(v).toLocaleDateString(undefined,{year:"numeric",month:"short",day:"numeric"});
const sourceName=(d:ResumeDraft)=>d.origin==="generated"?"Generated from verified sources":d.origin==="imported"?"User-provided text":"Saved records";
function styleVars(id:ResumeTemplateId):CSSProperties {
  const t=resumeTemplate(id);
  return {
    "--resume-accent":t.accent,"--resume-font":templateFont(t),"--resume-align":t.alignment,
    "--resume-title":t.titleSize+"pt","--resume-body":t.bodySize+"pt","--resume-heading":t.headingSize+"pt",
    "--resume-leading":String(t.leading/t.bodySize),"--resume-gap":t.gap+"pt",
    "--resume-rule":t.rule==="none"?"0":t.rule==="heavy"?"2px":"1px",
    "--resume-margin":Math.round(t.margin*.7)+"px"
  } as CSSProperties;
}
const example = "Alex Morgan\nProfessional leader\n\nSUMMARY\nExperienced professional with a focus on measurable results.\n\nEXPERIENCE\nRecent role · Company\n• Led cross-functional projects.\n• Improved a documented process.\n\nEDUCATION\nDegree · University";
export function ResumePreview({text,template,mini=false}: {text:string;template:ResumeTemplateId;mini?:boolean}) {
  const blocks=useMemo(()=>resumeBlocks(text),[text]);
  return <article className={"rl-paper"+(mini?" rl-paper-mini":"")} style={styleVars(template)} aria-hidden={mini||undefined}>
    {blocks.map((b,i)=>b.kind==="title"?<h2 key={i}>{b.text}</h2>:b.kind==="heading"?<h3 key={i}>{b.text}</h3>:<p className={"rl-"+b.kind} key={i}>{b.text}</p>)}
  </article>;
}
export function ResumeTemplatePicker({selected,onChange,disabled=false,multiple=true}: {selected:ResumeTemplateId[];onChange:(styles:ResumeTemplateId[])=>void;disabled?:boolean;multiple?:boolean}) {
  return <div className="rl-template-grid" role="group" aria-label={multiple?"Choose one or more résumé templates":"Choose a résumé template"}>
    {RESUME_TEMPLATES.map(t=><button key={t.id} type="button" className={"rl-template"+(selected.includes(t.id)?" is-selected":"")} aria-pressed={selected.includes(t.id)} disabled={disabled} onClick={()=>onChange(multiple?(selected.includes(t.id)?selected.filter(id=>id!==t.id):[...selected,t.id]):[t.id])}>
      <div className="rl-thumbnail"><ResumePreview text={example} template={t.id} mini/>{selected.includes(t.id)&&<span className="rl-template-tick"><Check size={13}/></span>}</div>
      <strong>{t.name}</strong><span>{t.description}</span>
    </button>)}
  </div>;
}
function stylesSelect(value:ResumeTemplateId,onChange:(v:ResumeTemplateId)=>void,label:string){
  return <select aria-label={label} value={value} onChange={e=>onChange(resumeTemplate(e.target.value).id)}>{RESUME_TEMPLATES.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select>;
}
type BufferedEdit = ResumeVersionEdit & { baseUpdated: string };
export function PersonResumeLibrary({mp}: {mp:Mindprint}) {
  const rows=useStore(s=>s.profileResumes??[]);
  const active=activeProfileResumes(rows,mp.id);
  const [selected,setSelected]=useState<string[]>([]);
  const [activeId,setActiveId]=useState("");
  const [styles,setStyles]=useState<ResumeTemplateId[]>(["classic"]);
  const [title,setTitle]=useState("");
  const [paste,setPaste]=useState("");
  const [pasteOpen,setPasteOpen]=useState(false);
  const [createOpen,setCreateOpen]=useState(active.length===0);
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState("");
  const [error,setError]=useState("");
  const [batch,setBatch]=useState<BufferedEdit[]|null>(null);
  const [deleting,setDeleting]=useState(false);
  const request=useRef<AbortController|null>(null);
  const alive=useRef(true);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;request.current?.abort();};},[]);
  const current=active.find(r=>r.id===activeId)??active[0];
  const validSelected=selected.filter(id=>active.some(r=>r.id===id));
  const currentEdit=batch?.find(e=>e.id===current?.id);
  const previewText=currentEdit?.text??current?.draft?.text??"";
  const previewStyle=currentEdit?.templateId??current?.templateId??"classic";
  const fallback=useMemo(()=>buildResume(mp),[mp]);
  const tell=(msg:string)=>{setError("");setStatus(msg);};
  function fail(e:unknown){setStatus("");setError(errorText(e));}
  function toggle(id:string){setDeleting(false);setSelected(s=>s.includes(id)?s.filter(x=>x!==id):[...s,id]);}
  function ensurePerson(){
    if(mp.demo||!getState().mindprints.some(p=>p.id===mp.id&&!p.demo))throw new Error("Select a saved person in your private library.");
  }
  function commitNew(draft:ResumeDraft){
    ensurePerson();
    const now=time();
    const state=getState();
    const latest=migrateProfileResumes(state.profileResumes,state.mindprints);
    const versions=createResumeVersions(latest,mp.id,draft,styles,title,now,newId);
    setState(s=>({...s,profileResumes:[...migrateProfileResumes(s.profileResumes,s.mindprints),...versions]}));
    setSelected(versions.map(r=>r.id));setActiveId(versions[0].id);
    setCreateOpen(false);setPaste("");setPasteOpen(false);setTitle("");
    tell("Saved "+versions.length+" independent résumé version"+(versions.length===1?".":"s.")+" Cloud sync follows your vault status.");
  }
  async function create(mode:"ai"|"records"|"copy"|"paste"){
    if(busy||batch)return;
    setError("");setStatus("");
    try{
      ensurePerson();if(!styles.length)throw new Error("Choose at least one template.");
      if(active.length+styles.length>MAX_RESUME_VERSIONS)throw new Error("Delete an older version before creating more.");
      if(mode==="copy"){
        if(!current?.draft)throw new Error("Open a résumé to copy.");commitNew(current.draft);return;
      }
      if(mode==="paste"){
        if(!paste.trim())throw new Error("Paste the résumé text first.");
        commitNew({text:paste,origin:"imported",updatedAt:time(),checks:["User-provided text. Verify all facts, dates and contact information before sharing."],refs:[]});return;
      }
      if(mode==="records"){
        commitNew({text:fallback.text,origin:"records",updatedAt:time(),checks:fallback.review.slice(1),refs:fallback.refs});return;
      }
      const owner=getSyncedVaultOwner();if(!owner)throw new Error("Wait for your private vault to connect, or use saved records instead.");
      setBusy(true);
      const controller=new AbortController();request.current=controller;
      const headers:Record<string,string>={"content-type":"application/json"};
      const token=readGateToken();if(token)headers["x-mp-gate"]=token;
      const res=await fetch("/api/resume-studio",{method:"POST",headers,body:JSON.stringify({action:"generate",mindprintId:mp.id}),signal:controller.signal});
      if(!res.ok)throw new Error((await res.text()).slice(0,240)||"Could not generate a résumé.");
      const payload=await res.json() as {draft?:ResumeDraft};
      if(!alive.current||controller.signal.aborted)return;
      if(getSyncedVaultOwner()!==owner)throw new Error("Your vault session changed. No résumé was saved.");
      const draft=sanitizeResumeDraft(payload.draft);if(!draft)throw new Error("No usable résumé was returned.");
      commitNew(draft);
    }catch(e){if(alive.current)fail(e);}
    finally{if(alive.current)setBusy(false);request.current=null;}
  }
  function edit(ids:string[]){
    const edits=active.filter(r=>ids.includes(r.id)&&r.draft).map(r=>({id:r.id,title:r.title,templateId:r.templateId,text:r.draft!.text,baseUpdated:r.updatedAt}));
    if(!edits.length)return;setBatch(edits);setActiveId(edits[0].id);setDeleting(false);setStatus("");setError("");
  }
  function setEdit(id:string,patch:Partial<ResumeVersionEdit>){setBatch(b=>b?.map(e=>e.id===id?{...e,...patch}:e)??null);}
  function save(){
    if(!batch)return;
    try{
      ensurePerson();
      const state=getState();const latest=migrateProfileResumes(state.profileResumes,state.mindprints);
      if(batch.some(e=>latest.find(r=>r.id===e.id&&r.mindprintId===mp.id)?.updatedAt!==e.baseUpdated))throw new Error("A version changed in your vault while editing. Your unsaved text is still here; review it before reopening the version.");
      const result=editResumeVersions(latest,mp.id,batch,time());
      setState(s=>({...s,profileResumes:result}));
      tell("Saved "+batch.length+" résumé "+(batch.length===1?"version.":"versions."));setBatch(null);
    }catch(e){fail(e);}
  }
  function remove(){
    try{
      ensurePerson();const state=getState();const latest=migrateProfileResumes(state.profileResumes,state.mindprints);
      const still=validSelected.filter(id=>latest.some(r=>r.id===id&&r.mindprintId===mp.id&&!r.deletedAt));
      if(!still.length)throw new Error("Select at least one version.");
      setState(s=>({...s,profileResumes:deleteResumeVersions(latest,mp.id,still,time())}));
      setSelected([]);setDeleting(false);tell("Deleted "+still.length+" résumé "+(still.length===1?"version.":"versions."));
    }catch(e){fail(e);}
  }
  const exportName = current ? resumeFileName(mp.subject.name)+"_"+(current.title.replace(/[^\p{L}\p{N} _-]/gu,"").trim().replace(/\s+/g,"_").slice(0,60)||current.templateId) : "";
  function exportCurrent(type:"pdf"|"word"|"txt"|"print"){
    if(!current?.draft||batch)return;
    try{
      const text=current.draft.text, style=current.templateId;
      if(type==="pdf"){const file=resumePdfFile(text,mp.subject.name,style,exportName);downloadResumeFile(file,file.name);}
      else if(type==="print") printResume(text,style,exportName);
      else if(type==="word")downloadResumeFile(resumeWordFile(text,style,mp.subject.name),exportName+".doc");
      else downloadResumeFile(new Blob([text],{type:"text/plain;charset=utf-8"}),exportName+".txt");
      setError("");
    }catch(e){fail(e);}
  }
  if(mp.demo)return <div className="rl-empty"><FileText/><p>Open a saved Mindprint to create a private résumé library.</p></div>;
  return <div className="rl-library">
    <div className="rl-library-head"><div><h2>Résumé library</h2><p>{mp.subject.name} · {active.length} of {MAX_RESUME_VERSIONS} saved versions</p></div><button type="button" className="rl-primary" disabled={busy||!!batch} onClick={()=>setCreateOpen(v=>!v)}><Plus size={16}/>{createOpen?"Hide templates":"New résumé"}</button></div>
    {createOpen&&<section className="rl-create" aria-label="Create résumé versions">
      <div className="rl-create-top"><div><h3>Choose a design</h3><p>Select one or several templates. Each becomes its own editable version.</p></div><span>{styles.length} selected</span></div>
      <ResumeTemplatePicker selected={styles} onChange={setStyles} disabled={busy||!!batch}/>
      <div className="rl-create-controls"><label>Version name <input maxLength={80} value={title} disabled={busy||!!batch} placeholder="Optional, e.g. Director of Marketing" onChange={e=>setTitle(e.target.value)}/></label><div className="rl-actions">
        <button type="button" className="rl-primary" disabled={busy||!styles.length||!!batch} onClick={()=>void create("ai")}><Sparkles size={16}/>{busy?"Generating…":"Generate "+(styles.length||"")+" "+(styles.length===1?"résumé":"résumés")}</button>
        <button type="button" disabled={busy||!styles.length||!!batch} onClick={()=>void create("records")}>Use saved records</button>
        {current&&<button type="button" disabled={busy||!styles.length||!!batch} onClick={()=>void create("copy")}><Copy size={15}/>Copy open résumé into styles</button>}
        <button type="button" disabled={busy||!!batch} onClick={()=>setPasteOpen(v=>!v)}>Paste résumé text</button>
      </div></div>
      {pasteOpen&&<div className="rl-paste"><textarea aria-label="Paste résumé text" rows={8} maxLength={30000} value={paste} onChange={e=>setPaste(e.target.value)} placeholder="Paste the person's résumé…"/><button type="button" className="rl-primary" disabled={!paste.trim()||!styles.length||busy||!!batch} onClick={()=>void create("paste")}>Save pasted text in selected styles</button></div>}
      <p className="rl-note">Generation uses the saved person's verified sources once, then applies each layout locally. No new facts are added by a template. Review every generated or imported résumé before using it.</p>
    </section>}
    {(error||status)&&<p className={"rl-status"+(error?" is-error":"")} role={error?"alert":"status"}>{error||status}</p>}
    {active.length>0&&<div className="rl-workspace">
      <aside className="rl-list">
        <div className="rl-list-top"><label><input type="checkbox" checked={validSelected.length===active.length} disabled={busy||!!batch} onChange={e=>{setSelected(e.target.checked?active.map(r=>r.id):[]);setDeleting(false);}}/>Select all</label><span>{validSelected.length} selected</span></div>
        <div className="rl-actions"><button type="button" disabled={!validSelected.length||busy||!!batch} onClick={()=>edit(validSelected)}>Edit selected</button><button type="button" className="rl-danger" disabled={!validSelected.length||busy||!!batch} onClick={()=>setDeleting(true)}><Trash2 size={15}/>Delete selected</button></div>
        {deleting&&<div className="rl-delete-confirm" role="alert"><strong>Delete {validSelected.length} selected {validSelected.length===1?"version":"versions"}?</strong><p>This removes the saved résumé text from this person's library.</p><div className="rl-actions"><button type="button" onClick={()=>setDeleting(false)}>Cancel</button><button className="rl-danger" type="button" onClick={remove}>Confirm deletion</button></div></div>}
        <div className="rl-versions">{active.map(v=><div key={v.id} className={"rl-version"+(current?.id===v.id?" is-active":"")}><input type="checkbox" aria-label={"Select "+v.title} checked={validSelected.includes(v.id)} disabled={busy||!!batch} onChange={()=>toggle(v.id)}/><button type="button" className="rl-version-open" onClick={()=>setActiveId(v.id)}><FileText size={17}/><span><strong>{v.title}</strong><small>{resumeTemplate(v.templateId).name} · {date(v.updatedAt)}</small></span></button></div>)}</div>
      </aside>
      <div className="rl-main">
        {batch&&<section className="rl-edit" aria-label="Edit selected versions"><div className="rl-create-top"><div><h3>Edit {batch.length} {batch.length===1?"version":"versions"}</h3><p>Change each version independently. Save all changes together.</p></div><button type="button" aria-label="Cancel edits" onClick={()=>{if(confirm("Discard unsaved résumé edits?"))setBatch(null);}}><X size={16}/></button></div>{batch.length>1&&<label>Apply a design to every selected version <select value="" onChange={e=>{if(e.target.value)setBatch(b=>b?.map(x=>({...x,templateId:resumeTemplate(e.target.value).id}))??null);}}><option value="">Keep individual styles</option>{RESUME_TEMPLATES.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>}
        {batch.map(e=><div key={e.id} className="rl-edit-version"><div className="rl-edit-fields"><label>Version name<input maxLength={120} value={e.title} onChange={v=>setEdit(e.id,{title:v.target.value})}/></label><label>Template{stylesSelect(e.templateId,v=>setEdit(e.id,{templateId:v}),"Template for "+e.title)}</label></div><textarea aria-label={"Text for "+e.title} rows={12} maxLength={30000} value={e.text} onFocus={()=>setActiveId(e.id)} onChange={v=>setEdit(e.id,{text:v.target.value})}/><button type="button" onClick={()=>setActiveId(e.id)}>Preview this version</button></div>)}
        <button type="button" className="rl-primary" onClick={save}><Check size={16}/>Save all {batch.length} {batch.length===1?"version":"versions"}</button></section>}
        {current&&<section className="rl-preview" aria-label="Résumé preview"><div className="rl-preview-head"><div><h3>{currentEdit?.title??current.title}</h3><p>{resumeTemplate(previewStyle).name} · {sourceName(current.draft!)}</p></div><button type="button" disabled={busy||!!batch} onClick={()=>edit([current.id])}>Edit version</button></div>
          <ResumePreview text={previewText} template={previewStyle}/>
          <div className="rl-actions rl-exports">
            <button type="button" disabled={!!batch} onClick={()=>void navigator.clipboard.writeText(previewText).then(()=>toast.success("Copied")).catch(()=>toast.error("Clipboard unavailable"))}><Copy size={15}/>Copy</button>
            {supportsResumePdf(previewText+" "+mp.subject.name)&&<button type="button" disabled={!!batch} onClick={()=>exportCurrent("pdf")}><Download size={15}/>PDF</button>}
            <button type="button" disabled={!!batch} onClick={()=>exportCurrent("word")}><Download size={15}/>Word-compatible</button>
            <button type="button" disabled={!!batch} onClick={()=>exportCurrent("txt")}>TXT</button>
            <button type="button" disabled={!!batch} onClick={()=>exportCurrent("print")}><Printer size={15}/>Print / Save PDF</button>
          </div>
          <details className="rl-checks"><summary>Review facts and sources ({current.draft!.refs.length})</summary><ul><li>Confirm name, preferred contact details, dates and current role before sending.</li>{current.draft!.checks.map((c,i)=><li key={i}>{c}</li>)}</ul>{current.draft!.refs.map((r,i)=><div key={i}><p>{r.detail}</p>{r.url?<a href={r.url} target="_blank" rel="noopener noreferrer">{r.sourceName}</a>:<span>{r.sourceName}</span>}</div>)}</details>
        </section>}
      </div>
    </div>}
    {!active.length&&!createOpen&&<div className="rl-empty"><LayoutTemplate size={24}/><p>No saved résumés yet.</p><button type="button" onClick={()=>setCreateOpen(true)}>Choose templates</button></div>}
    <p className="rl-note">Private to this Mindprint account. Each version belongs to this person and is not included in public reports.</p>
  </div>;
}
