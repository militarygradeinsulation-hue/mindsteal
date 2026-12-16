import { reportPdfBytes, supportsResumePdf, type ReportBlock } from "./report-mobile-export";

const headings = new Set([
  "SUMMARY", "PROFESSIONAL SUMMARY", "SKILLS", "CORE SKILLS", "KEY QUALIFICATIONS", "EXPERIENCE", "PROFESSIONAL EXPERIENCE",
  "SELECTED ACCOMPLISHMENTS", "SELECTED ACHIEVEMENTS", "ACHIEVEMENTS", "PROJECTS", "EDUCATION", "CERTIFICATIONS", "PROFESSIONAL AFFILIATIONS", "AFFILIATIONS", "TRAINING", "LANGUAGES", "CONTACT", "INTERESTS", "LEADERSHIP", "VOLUNTEER EXPERIENCE", "PUBLICATIONS", "REFERENCES",
]);

/** The same generated/edited text is used for preview and export. */
export function resumeBlocks(text: string): ReportBlock[] {
  let section="";
  return text.trim().split(/\r?\n/).map(line=>line.trim()).filter(Boolean).map((line,i)=>{
    if(i===0)return {kind:"title",text:line};
    if(headings.has(line.toUpperCase()) && line===line.toUpperCase()){
      section=line;
      return {kind:"heading",text:line};
    }
    return {kind:line.startsWith("• ")||line.startsWith("- ")?"bullet":(section==="PROFESSIONAL EXPERIENCE"||section==="EXPERIENCE")?"subheading":"body",text:line};
  });
}

export function resumeFileName(name: string): string {
  const slug=name.normalize("NFC").replace(/[^\p{L}\p{N} _-]/gu,"").trim().replace(/\s+/g,"_").slice(0,100);
  return (slug||"Profile")+"_Resume";
}

export function resumePdfFile(text: string, name: string): File {
  if(!supportsResumePdf(text+" "+name))throw new Error("Print / Save PDF preserves characters outside the built-in PDF font.");
  const bytes=reportPdfBytes(resumeBlocks(text),name,{layout:"resume"});
  const buffer=new ArrayBuffer(bytes.length);
  new Uint8Array(buffer).set(bytes);
  return new File([buffer],resumeFileName(name)+".pdf",{type:"application/pdf"});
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
