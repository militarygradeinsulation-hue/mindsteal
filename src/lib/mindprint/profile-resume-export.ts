import { reportPdfBytes, supportsResumePdf, type ReportBlock } from "./report-mobile-export";

import { DEFAULT_RESUME_TEMPLATE, resumeDocumentCss, type ResumeTemplateId } from "./resume-templates";

const headings = new Set([
  "PROFESSIONAL SUMMARY", "SKILLS", "PROFESSIONAL EXPERIENCE",
  "SELECTED ACCOMPLISHMENTS", "EDUCATION", "CERTIFICATIONS", "PROFESSIONAL AFFILIATIONS",
  "CONTACT", "EXPERIENCE", "SUMMARY", "PROJECTS", "SELECTED WORK", "TECHNICAL SKILLS", "CORE COMPETENCIES", "AWARDS", "VOLUNTEER EXPERIENCE", "PUBLICATIONS",
]);

/** The same generated/edited text is used for preview and export. */
export function resumeBlocks(text: string): ReportBlock[] {
  let section="";
  return text.trim().split(/\r?\n/).map(line=>line.trim()).filter(Boolean).map((line,i)=>{
    if(i===0)return {kind:"title",text:line};
    if(headings.has(line.toUpperCase()) || (/^[A-Z][A-Z &/.,()\x27-]{3,50}$/.test(line) && !/^\d/.test(line))){
      section=line;
      return {kind:"heading",text:line};
    }
    return {kind:/^[•●*-]\s/.test(line)?"bullet":["PROFESSIONAL EXPERIENCE","EXPERIENCE","EDUCATION"].includes(section.toUpperCase())?"subheading":"body",text:line};
  });
}

export function resumeFileName(name: string): string {
  const slug=name.normalize("NFC").replace(/[^\p{L}\p{N} _-]/gu,"").trim().replace(/\s+/g,"_").slice(0,100);
  return (slug||"Profile")+"_Resume";
}

export function resumePdfFile(text: string, name: string, style: ResumeTemplateId = DEFAULT_RESUME_TEMPLATE, filename = resumeFileName(name)): File {
  if(!supportsResumePdf(text+" "+name))throw new Error("Print / Save PDF preserves characters outside the built-in PDF font.");
  const bytes=reportPdfBytes(resumeBlocks(text),name,{layout:"resume",resumeTemplate:style});
  const buffer=new ArrayBuffer(bytes.length);
  new Uint8Array(buffer).set(bytes);
  return new File([buffer],filename+".pdf",{type:"application/pdf"});
}

export function downloadResumeFile(blob: Blob, filename: string) {
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a");
  a.href=url;
  a.download=filename;
  a.style.display="none";
  document.body.appendChild(a);
  try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
}

const escapeHtml=(s:string)=>s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
export function styledResumeHtml(text:string, style:ResumeTemplateId=DEFAULT_RESUME_TEMPLATE, title="Résumé") {
  const body=resumeBlocks(text).map(b=>{
    const tag=b.kind==="title"?"h1":b.kind==="heading"?"h2":"p";
    const cls=b.kind==="bullet"?' class="bullet"':b.kind==="subheading"?' class="role"':"";
    const line=b.kind==="bullet"?b.text.replace(/^[•\-*]\s+/,""):b.text;
    return "<"+tag+cls+">"+escapeHtml(line)+"</"+tag+">";
  }).join("\n");
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>'+escapeHtml(title)+'</title><style>'+resumeDocumentCss(style)+'</style></head><body>'+body+'</body></html>';
}
export function resumeWordFile(text:string, style:ResumeTemplateId, name:string) {
  return new Blob([styledResumeHtml(text,style,name)],{type:"application/msword"});
}
export function printResume(text:string, style:ResumeTemplateId, name:string) {
  const frame=document.createElement("iframe");
  frame.style.cssText="position:fixed;top:0;left:-200vw;width:800px;height:1000px;border:0";
  frame.setAttribute("title","Print résumé");
  document.body.appendChild(frame);
  const doc=frame.contentDocument, win=frame.contentWindow;
  if(!doc||!win){frame.remove();throw new Error("Print is unavailable.");}
  doc.open();doc.write(styledResumeHtml(text,style,name));doc.close();
  win.addEventListener("afterprint",()=>setTimeout(()=>frame.remove(),500),{once:true});
  try{win.focus();win.print();}finally{setTimeout(()=>frame.remove(),120000);}
}
