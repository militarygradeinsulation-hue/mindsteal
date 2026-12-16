import { describe,expect,it } from "vitest";
import { RESUME_LAYOUTS,RESUME_FORMATS,DEMO_RESUME,parseResume,orderedResume,formattedResumeText,resumeHtml,resumeMarkup,sanitizeResumeAppearance,resumeReview } from "./resume-layouts";
import { sanitizeResumeDraft } from "./resume-draft";
import { sanitizeResumeStudio } from "./resume-studio";
import { resumeBlocks } from "./profile-resume-export";

describe("resume designs and reading order",()=>{
 it("keeps the same content in every design and reading structure",()=>{
   const parsed=parseResume(DEMO_RESUME);
   expect(RESUME_LAYOUTS).toHaveLength(7);
   for(const layout of RESUME_LAYOUTS)for(const format of RESUME_FORMATS){
     const appearance=sanitizeResumeAppearance({layout:layout.id,format:format.id});
     const html=resumeMarkup(DEMO_RESUME,appearance);
     expect(html).toContain("r-"+layout.id);
     expect(html).toContain(parsed.name);
     for(const section of parsed.sections)for(const line of section.lines.filter(Boolean))expect(html).toContain(line.replace(/^• /,"").replace(/&/g,"&amp;"));
     expect(parseResume(formattedResumeText(DEMO_RESUME,format.id)).sections.map(x=>x.heading).sort()).toEqual(parsed.sections.map(x=>x.heading).sort());
   }
 });
 it("changes reading hierarchy without hiding employment or adding qualifications",()=>{
   for(const [format,next] of [["chronological","Experience"],["hybrid","Skills"],["skills","Skills"],["education","Education"]] as const){
     const doc=orderedResume(DEMO_RESUME,format);
     expect(doc.sections[1].heading).toBe(next);
     expect(doc.sections.find(x=>x.heading==="Experience")?.lines.join(" ")).toContain("2019");
   }
   expect(resumeBlocks(formattedResumeText(DEMO_RESUME,"chronological")).some(b=>b.kind==="heading"&&b.text==="EXPERIENCE")).toBe(true);
 });
 it("sorts documented dated role blocks without guessing missing dates",()=>{
   const text="Candidate\n\nEXPERIENCE\nOld role · 2011–2012\n\nNew role · 2022–Present";
   expect(orderedResume(text,"chronological").sections[0].lines[0]).toContain("New role");
   const unknown=text.replace("2011–2012","Undated");
   expect(orderedResume(unknown,"chronological").sections[0].lines[0]).toContain("Old role");
 });
 it("escapes untrusted content and refuses an arbitrary image URL",()=>{
   const html=resumeHtml("Candidate <script>alert(1)</script>\n\nSKILLS\n<img src=x onerror=alert(1)>",{layout:"linen",format:"chronological"},"javascript:alert(1)");
   expect(html).not.toContain("<script>");expect(html).not.toContain("<img src=x");expect(html).not.toContain('src="javascript:');
   expect(html).toContain("&lt;script&gt;");
 });
 it("retains appearance in private saved drafts and defaults invalid selections",()=>{
   const appearance={layout:"copper",format:"education"};
   const at="2026-12-15T22:00:00Z";
   expect(sanitizeResumeDraft({text:"Candidate",updatedAt:at,appearance})?.appearance).toEqual(appearance);
   expect(sanitizeResumeStudio({drafts:[{id:"rd_12345678",original:"Original",rewritten:"Rewritten",createdAt:at,updatedAt:at,appearance}]}).drafts[0].appearance).toEqual(appearance);
   expect(sanitizeResumeAppearance({layout:"<script>",format:"any"})).toEqual({layout:"classic",format:"chronological"});
 });
 it("flags generic phrases and missing dates without manufacturing numbers",()=>{
   expect(resumeReview("Candidate\n\nSUMMARY\nResults-driven professional\n\nEXPERIENCE\nOperator")).toEqual(expect.arrayContaining([expect.stringContaining("generic"),expect.stringContaining("dates"),expect.stringContaining("measurable")]));
 });
});
