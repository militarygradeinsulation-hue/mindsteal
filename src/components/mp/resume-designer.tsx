import { useMemo, useState } from "react";
import { Check, Download, Printer, ImagePlus } from "lucide-react";
import { toast } from "sonner";
import { RESUME_LAYOUTS, RESUME_FORMATS, DEMO_RESUME, RESUME_WRITING_RULES, RESUME_GUIDE_URL, resumeHtml, formattedResumeText, parseResume, resumeReview, type ResumeAppearance } from "@/lib/mindprint/resume-layouts";
import { resumeFileName, resumePdfFile, downloadResumeFile } from "@/lib/mindprint/profile-resume-export";
import { supportsResumePdf } from "@/lib/mindprint/report-mobile-export";

const button="inline-flex min-h-10 items-center justify-center gap-2 rounded border border-line-strong bg-panel-2 px-3 py-2 text-xs text-foreground hover:border-amber hover:text-amber disabled:opacity-40";
const save=(html:string,name:string,type:string)=>downloadResumeFile(new Blob([html],{type}),name);
function printResume(html:string){
  const frame=document.createElement("iframe");
  frame.setAttribute("title","Print resume");
  frame.style.cssText="position:fixed;left:-200vw;top:0;width:816px;height:1056px;border:0";
  const cleanup=()=>{if(frame.isConnected)frame.remove();};
  frame.onload=()=>{
    const win=frame.contentWindow;if(!win){cleanup();toast.error("Print preview unavailable.");return;}
    win.addEventListener("afterprint",()=>setTimeout(cleanup,500),{once:true});
    try{win.focus();win.print();}catch{cleanup();toast.error("Print unavailable. Download the styled HTML instead.");}
    setTimeout(cleanup,120000);
  };
  frame.srcdoc=html;document.body.appendChild(frame);
}
function Preview({html,label}:{html:string;label:string}){
  const [height,setHeight]=useState(1056);
  return <div className="overflow-auto rounded border border-line-strong bg-[#30353b] p-3">
    <iframe title={label} sandbox="allow-same-origin" srcDoc={html}
      onLoad={ev=>{const doc=ev.currentTarget.contentDocument;const h=doc?.querySelector(".r-document")?.scrollHeight;if(h)setHeight(Math.max(1056,h+8));}}
      style={{width:"816px",height:height+"px",maxWidth:"none",border:0,display:"block",margin:"auto",background:"white"}} />
  </div>;
}
export function ResumeDesigner({text,appearance,onChange,name,showPreview=true}:{text:string;appearance:ResumeAppearance;onChange:(v:ResumeAppearance)=>void;name?:string;showPreview?:boolean}){
  const [photo,setPhoto]=useState<{data:string;owner:string}|null>(null);
  const candidate=name||parseResume(text).name||"";
  const selectedPhoto=photo?.owner===candidate?photo.data:undefined;
  const filename=resumeFileName(candidate||"Resume");
  const layout=RESUME_LAYOUTS.find(x=>x.id===appearance.layout)??RESUME_LAYOUTS[0];
  const format=RESUME_FORMATS.find(x=>x.id===appearance.format)??RESUME_FORMATS[0];
  const has=!!text.trim();
  const html=useMemo(()=>resumeHtml(has?text:DEMO_RESUME,appearance,has?selectedPhoto:undefined),[text,appearance,selectedPhoto,has]);
  const atsText=useMemo(()=>formattedResumeText(text,appearance.format),[text,appearance.format]);
  const checks=useMemo(()=>resumeReview(text),[text]);
  const nativePdf=has&&supportsResumePdf(atsText+" "+candidate);
  const choosePhoto=(file?:File)=>{
    if(!file)return;
    if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>2_000_000){toast.error("Choose a JPG, PNG or WebP photo under 2 MB.");return;}
    const reader=new FileReader();
    reader.onload=()=>{if(typeof reader.result==="string")setPhoto({data:reader.result,owner:candidate});};
    reader.onerror=()=>toast.error("Could not read the photo.");
    reader.readAsDataURL(file);
  };
  return <section className="space-y-4 rounded border border-line bg-panel p-4" aria-label="Resume design studio">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h3 className="text-lg font-semibold text-foreground">Design & format</h3><p className="mt-1 text-xs text-fg-muted">Choose a visual design and a separate reading order. Your draft and source evidence stay intact.</p></div>
      <label className="min-w-52 text-xs text-fg-muted">Writing structure
        <select aria-label="Resume writing structure" className="mt-1 block w-full rounded border border-line-strong bg-panel-2 p-2 text-sm text-foreground" value={appearance.format} onChange={ev=>onChange({...appearance,format:ev.target.value as ResumeAppearance["format"]})}>
          {RESUME_FORMATS.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}
        </select>
      </label>
    </div>
    <p className="text-xs text-fg-muted">{format.description}</p>
    <div role="group" aria-label="Resume visual templates" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
      {RESUME_LAYOUTS.map(l=><button type="button" key={l.id} aria-pressed={appearance.layout===l.id}
        onClick={()=>onChange({...appearance,layout:l.id as ResumeAppearance["layout"]})}
        className={"relative min-w-0 rounded border p-2 text-left transition-colors "+(appearance.layout===l.id?"border-amber bg-amber/10":"border-line bg-panel-2 hover:border-amber/60")}>
        <div className="mx-auto overflow-hidden rounded-sm bg-white shadow" style={{width:100,height:129.4}}>
          <iframe title={l.name+" sample"} aria-hidden="true" tabIndex={-1} loading="lazy" sandbox="" srcDoc={resumeHtml(DEMO_RESUME,{layout:l.id as ResumeAppearance["layout"],format:"chronological"})} style={{width:816,height:1056,transform:"scale(.122549)",transformOrigin:"top left",border:0,pointerEvents:"none"}}/>
        </div>
        <div className="mt-2 flex items-center gap-1 text-xs font-semibold text-foreground">{appearance.layout===l.id&&<Check size={13} className="shrink-0 text-amber"/>}{l.name}</div>
        <p className="mt-1 text-[10px] leading-4 text-fg-muted">{l.description}</p>
      </button>)}
    </div>
    <p className="text-xs text-fg-muted">{layout.ats?"Single-column reading order; suitable for most application portals. Test the extracted text before submitting.":"Presentation layout for direct sharing. For online applications, use the single-column ATS export below."}</p>
    {appearance.layout==="linen"&&has&&<div className="flex flex-wrap items-center gap-2 text-xs text-fg-muted"><label className={button+" cursor-pointer"}><ImagePlus size={14}/>Add optional portrait<input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" onChange={ev=>choosePhoto(ev.target.files?.[0])}/></label>{selectedPhoto&&<button className={button} type="button" onClick={()=>setPhoto(null)}>Remove portrait</button>}<span>Optional for direct sharing only. The photo stays in this tab; never included in the ATS export.</span></div>}
    {has&&<div className="flex flex-wrap gap-2">
      <button type="button" className={button} onClick={()=>printResume(html)}><Printer size={15}/>Print / Save styled PDF</button>
      <button type="button" className={button} onClick={()=>save(html,filename+"_"+appearance.layout+".html","text/html;charset=utf-8")}><Download size={15}/>Styled HTML</button>
      <button type="button" className={button} onClick={()=>{try{if(nativePdf){const file=resumePdfFile(atsText,candidate||"Resume");downloadResumeFile(file,file.name);}else printResume(resumeHtml(text,{...appearance,layout:"classic"}));}catch{toast.error("Use Print / Save ATS PDF instead.");}}}><Download size={15}/>{nativePdf?"Download ATS PDF":"Print / Save ATS PDF"}</button>
      <button type="button" className={button} onClick={()=>save(resumeHtml(text,{...appearance,layout:"classic"}),filename+".doc","application/msword")}><Download size={15}/>Word-compatible ATS</button>
      <button type="button" className={button} onClick={()=>save(atsText,filename+".txt","text/plain;charset=utf-8")}><Download size={15}/>ATS text</button>
    </div>}
    {showPreview&&<div className="space-y-2"><div className="flex items-center justify-between gap-2"><h4 className="text-sm font-semibold">{has?"Live document preview":"Template preview (fictional sample)"}</h4><span className="text-xs text-fg-muted">{layout.name} · {format.name}</span></div><Preview html={html} label={has?"Your formatted resume":"Fictional resume template example"}/></div>}
    {has&&<div className="rounded border border-line p-3"><h4 className="text-sm font-semibold">Before you apply</h4>{checks.length?<ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-fg-muted">{checks.map(x=><li key={x}>{x}</li>)}</ul>:<p className="mt-2 text-xs text-fg-muted">No basic writing flags found. Confirm the facts and test the PDF text before submitting.</p>}<p className="mt-2 text-xs text-fg-muted">Copy the PDF into a plain-text editor and verify the reading order. These are editorial checks, not a guaranteed ATS score.</p></div>}
    <details className="text-xs text-fg-muted"><summary className="cursor-pointer text-amber">Writing rules and hiring guidance</summary><ul className="mt-2 list-disc space-y-1 pl-5">{RESUME_WRITING_RULES.map(r=><li key={r}>{r}</li>)}</ul><a className="mt-2 inline-block text-amber underline" href={RESUME_GUIDE_URL} target="_blank" rel="noopener noreferrer">Johnson & Johnson 2027 resume guide</a></details>
  </section>;
}
