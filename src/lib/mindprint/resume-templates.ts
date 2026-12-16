/** Resume designs are shared by the live preview, native PDF, Word and print.
 * Single-column templates preserve chronological text order for ATS readers. */
export const RESUME_TEMPLATES = [
  { id: "classic", name: "Classic ATS", description: "Straightforward, conservative, single column.", accent: "#1a4967", font: "sans", alignment: "left", rule: "thin", titleSize: 23, bodySize: 10.5, headingSize: 11.5, leading: 13.5, gap: 5, margin: 48 },
  { id: "modern", name: "Modern Professional", description: "Bold name, accent section rules, open spacing.", accent: "#176b5b", font: "sans", alignment: "left", rule: "heavy", titleSize: 27, bodySize: 10.5, headingSize: 12, leading: 15, gap: 5, margin: 46 },
  { id: "executive", name: "Executive", description: "Centered name, refined serif typography.", accent: "#26364f", font: "serif", alignment: "center", rule: "thin", titleSize: 28, bodySize: 11, headingSize: 12, leading: 15.5, gap: 6, margin: 54 },
  { id: "minimal", name: "Minimal", description: "Monochrome, spacious and distraction-free.", accent: "#252525", font: "sans", alignment: "left", rule: "none", titleSize: 25, bodySize: 11, headingSize: 11, leading: 16, gap: 6, margin: 57 },
  { id: "compact", name: "Compact", description: "Dense but readable for an extensive career.", accent: "#303b4b", font: "sans", alignment: "left", rule: "thin", titleSize: 21, bodySize: 10, headingSize: 10.5, leading: 12.5, gap: 3, margin: 39 },
  { id: "editorial", name: "Editorial", description: "Warm serif type and an understated burgundy accent.", accent: "#873e58", font: "serif", alignment: "left", rule: "heavy", titleSize: 29, bodySize: 11, headingSize: 12, leading: 15.5, gap: 6, margin: 51 },
  { id: "technical", name: "Technical", description: "Crisp blue headings and a structured technical look.", accent: "#2459a0", font: "sans", alignment: "left", rule: "heavy", titleSize: 22, bodySize: 10.5, headingSize: 11.5, leading: 14, gap: 4, margin: 44 },
] as const;
export type ResumeTemplateId = typeof RESUME_TEMPLATES[number]["id"];
export type ResumeTemplate = typeof RESUME_TEMPLATES[number];
export const DEFAULT_RESUME_TEMPLATE: ResumeTemplateId = "classic";
export const resumeTemplate = (id: unknown): ResumeTemplate => RESUME_TEMPLATES.find(t => t.id === id) ?? RESUME_TEMPLATES[0];
export const templateId = (id: unknown): ResumeTemplateId => resumeTemplate(id).id;
export const templateFont = (t: ResumeTemplate) => t.font === "serif" ? 'Georgia,"Times New Roman",serif' : "Arial,Helvetica,sans-serif";
export function templatePdfColor(t: ResumeTemplate) {
  return [1,3,5].map(i => (parseInt(t.accent.slice(i,i+2),16)/255).toFixed(3)).join(" ");
}
/** One stylesheet for print and Word. Only controlled template tokens reach CSS. */
export function resumeDocumentCss(id: ResumeTemplateId) {
  const t=resumeTemplate(id);
  return "@page{size:letter;margin:"+t.margin+"pt}body{margin:0;background:white;color:#20252c;font:"+t.bodySize+"pt/"+(t.leading/t.bodySize).toFixed(2)+" "+templateFont(t)+";overflow-wrap:anywhere}"+
    "h1{font-size:"+t.titleSize+"pt;text-align:"+t.alignment+";color:"+t.accent+";margin:0 0 8pt;line-height:1.15;break-after:avoid}"+
    "h2{font-size:"+t.headingSize+"pt;color:"+t.accent+";margin:12pt 0 5pt;letter-spacing:.06em;break-after:avoid;"+(t.rule==="none"?"":"border-bottom:"+(t.rule==="heavy"?2:1)+"px solid "+t.accent+";padding-bottom:3pt;")+"}"+
    "p{margin:0 0 "+t.gap+"pt;white-space:pre-wrap}p.role{font-weight:bold;break-after:avoid}p.bullet{padding-left:13pt;text-indent:-9pt}p.bullet::before{content:'• '}";
}
