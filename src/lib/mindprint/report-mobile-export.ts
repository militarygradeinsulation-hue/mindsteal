/**
 * Portable, selectable-text PDF for installed iOS/Android Mindprint PWAs.
 * Keeps headings, paragraphs and evidence boundaries instead of concatenating
 * the entire report's DOM text into a wall of text. No AI or network call.
 */
import { resumeTemplate, templatePdfColor, type ResumeTemplateId } from "./resume-templates";
export type ReportBlockKind = "title" | "heading" | "subheading" | "body" | "bullet" | "caption";
export interface ReportBlock { kind: ReportBlockKind; text: string }

export function isInstalledApp(): boolean {
  if (typeof window === "undefined") return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || window.matchMedia?.("(display-mode: standalone)")?.matches === true;
}
export function reportPrintUrl(href: string): string {
  const u = new URL(href); u.searchParams.set("print", "1"); return u.toString();
}
const skip = (el: Element) => {
  const name = el.tagName.toLowerCase();
  return ["button", "nav", "script", "style", "svg", "canvas", "input", "textarea", "select"].includes(name)
    || el.matches(".no-print, .viz-no-print, [aria-hidden='true'], [hidden]");
};
const tidy = (text: string) => text.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();

/** Preserve semantic boundaries in DOM order; do not use flat textContent. */
export function reportBlocksFromElement(root: HTMLElement): ReportBlock[] {
  const blocks: ReportBlock[] = [];
  let buffer = "";
  const flush = (kind: ReportBlockKind = "body") => {
    const text = tidy(buffer); buffer = "";
    if (!text) return;
    // Ignore repeated adjacent identical labels from nested decorative wrappers.
    if (blocks.length && blocks[blocks.length - 1].text === text && blocks[blocks.length - 1].kind === kind) return;
    blocks.push({ kind, text });
  };
  const visit = (node: Node) => {
    if (node.nodeType === 3) { buffer += node.nodeValue ?? ""; return; }
    if (node.nodeType !== 1) return;
    const el = node as Element;
    if (skip(el)) return;
    const tag = el.tagName.toLowerCase();
    const heading: ReportBlockKind | null =
      tag === "h1" ? "title" : tag === "h2" ? "heading" :
      ["h3", "h4"].includes(tag) ? "subheading" : null;
    const listItem = tag === "li";
    const caption = tag === "figcaption" || tag === "small";
    const startsBlock = heading || ["p","li","blockquote","pre","div","section","article","tr","td","th","summary","figcaption","small"].includes(tag);
    if (startsBlock) flush();
    if (listItem) buffer += "- ";
    for (const child of Array.from(el.childNodes)) visit(child);
    if (heading) flush(heading);
    else if (listItem) flush("bullet");
    else if (caption) flush("caption");
    else if (startsBlock) flush();
    else if (["span","a","strong","em","b","i"].includes(tag) && buffer && !/\s$/.test(buffer)) buffer += " ";
  };
  visit(root); flush();
  return blocks.filter(b => b.text.length > 0).slice(0, 3000);
}
export function reportTextFromElement(root: HTMLElement): string {
  return reportBlocksFromElement(root).map(b => b.text).join("\n\n");
}
export function pdfFileName(name: string): string {
  const safe = name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "report";
  return "mindprint-" + safe + ".pdf";
}
function ascii(str: string) {
  return str.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, "-").replace(/\u2022/g, "*")
    .replace(/\u2026/g, "...").replace(/\u00b7/g, "-")
    .replace(/\u00ae/g, "(R)").replace(/\u00a9/g, "(C)")
    .replace(/[^\x20-\x7E]/g, "?");
}
// The standard PDF font has WinAnsi coverage. Preserve supported accented
// names and punctuation, and let callers fall back to browser print for other scripts.
const winAnsiExtra = "€\u0000‚ƒ„…†‡ˆ‰Š‹Œ\u0000Ž\u0000\u0000‘’“”•–—˜™š›œ\u0000žŸ";
function winAnsiByte(ch:string):number{
  const code=ch.codePointAt(0)??0;
  if((code>=32&&code<=126)||(code>=160&&code<=255))return code;
  const index=winAnsiExtra.indexOf(ch);
  return index>=0&&ch!=="\u0000"?128+index:-1;
}
export function supportsResumePdf(text:string):boolean{
  return [...text.normalize("NFC")].every(ch=>/\s/u.test(ch)||winAnsiByte(ch)>=0);
}
const literal = (s: string, resume=false) => {
  if(!resume)return "(" + ascii(s).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)") + ")";
  return "(" + [...tidy(s).normalize("NFC")].map(ch=>{
    const b=winAnsiByte(ch);
    if(b<0)throw new Error("Use browser print to preserve the original characters.");
    return b>=127?"\\"+b.toString(8).padStart(3,"0"):ch==="("||ch===")"||ch==="\\"?"\\"+ch:ch;
  }).join("") + ")";
};
function lines(text: string, size: number, width = 516, resume=false): string[] {
  const maxChars = Math.max(28, Math.floor(width / (size * (resume ? 0.59 : 0.53))));
  const out: string[] = [];
  let current = "";
  for (const word of (resume ? tidy(text).normalize("NFC") : ascii(tidy(text))).split(/\s+/)) {
    if (!word) continue;
    if (word.length > maxChars) {
      if (current) { out.push(current); current = ""; }
      for (let i = 0; i < word.length; i += maxChars) out.push(word.slice(i, i + maxChars));
      continue;
    }
    if (current && current.length + word.length + 1 > maxChars) { out.push(current); current = ""; }
    current = current ? current + " " + word : word;
  }
  if (current) out.push(current);
  return out;
}

/** Native text PDF: readable, paginated, selectable, no raster screenshot. */
export function reportPdfBytes(input: string | ReportBlock[], subject: string, options: { layout?: "resume"; resumeTemplate?: ResumeTemplateId } = {}): Uint8Array {
  const resume=options.layout==="resume";
  const style=resumeTemplate(options.resumeTemplate);
  const margin=resume?style.margin:48, width=612-margin*2;
  const accent=templatePdfColor(style);
  const blocks = typeof input === "string"
    ? input.split(/\n\s*\n/).map(text => ({ kind: "body" as const, text }))
    : input;
  const pages: string[][] = [[]];
  let y = resume ? 792-margin : 707;
  const newPage = () => { pages.push([]); y = resume ? 792-margin-10 : 707; };
  const add = (command: string) => pages[pages.length - 1].push(command);
  const textAt = (txt: string, x: number, pos: number, size: number, bold: boolean, color = "0.12 0.13 0.16") => {
    add(color + " rg BT /" + (bold ? "F2" : "F1") + " " + size +
      " Tf 1 0 0 1 " + x + " " + pos + " Tm " + literal(txt,resume) + " Tj ET");
  };
  for (const block of blocks) {
    const kind = block.kind;
    const size = kind === "title" ? (resume?style.titleSize:18) : kind === "heading" ? (resume?style.headingSize:14) : kind === "subheading" ? (resume?style.bodySize:11.5) : kind === "caption" ? 9 : resume?style.bodySize:10.5;
    const step = kind === "title" ? (resume?style.titleSize+6:25) : kind === "heading" ? (resume?style.headingSize+5:20) : kind === "subheading" ? (resume?style.leading+1:16) : resume?style.leading:15;
    const gap = resume ? (kind==="title"?8:kind==="heading"?5:kind==="bullet"?2:style.gap) : kind === "heading" ? 13 : kind === "subheading" ? 7 : kind === "title" ? 12 : 8;
    const wrapped = lines(block.text, size, width, resume);
    if (!wrapped.length) continue;
    // Keep section headings together with at least two subsequent lines.
    if (y < 78 + step * Math.min(wrapped.length + (kind === "heading" ? 2 : 0), 4)) newPage();
    y -= kind === "heading" ? (resume?8:12) : 0;
    for (const line of wrapped) {
      if (y < 66) newPage();
      const center = resume && kind==="title" && style.alignment==="center";
      const x = center ? Math.max(margin, (612-line.length*size*.53)/2) : margin;
      textAt(line, x, y, size, ["title","heading","subheading"].includes(kind),
        (kind==="heading"||kind==="subheading"||(resume&&kind==="title")) ? (resume?accent:"0.43 0.25 0.12") : "0.12 0.13 0.16");
      y -= step;
    }
    if(resume&&kind==="heading"&&style.rule!=="none")add(accent+" RG "+(style.rule==="heavy"?1.4:.6)+" w "+margin+" "+(y+4)+" m "+(612-margin)+" "+(y+4)+" l S");
    y -= gap;
  }
  const objects: string[] = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "", "<< /Type /Font /Subtype /Type1 /BaseFont /"+(resume&&style.font==="serif"?"Times-Roman":"Helvetica")+(resume?" /Encoding /WinAnsiEncoding":"")+" >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /"+(resume&&style.font==="serif"?"Times-Bold":"Helvetica-Bold")+(resume?" /Encoding /WinAnsiEncoding":"")+" >>",
  ];
  const ids: number[] = [];
  for (let i = 0; i < pages.length; i++) {
    const pageId = objects.length + 1, streamId = pageId + 1;
    ids.push(pageId);
    const header = "0.43 0.25 0.12 rg BT /F2 10 Tf 1 0 0 1 48 751 Tm " +
      literal("MINDPRINT  /  " + subject.slice(0, 65)) + " Tj ET\n" +
      "0.72 0.72 0.72 RG 0.6 w 48 741 m 564 741 l S\n";
    const footer = "0.45 0.45 0.45 rg BT /F1 9 Tf 1 0 0 1 48 39 Tm " +
      literal("MINDPRINT | " + subject + "    /    " + (i + 1) + " of " + pages.length) + " Tj ET\n";
    const resumeFooter = !resume ? "" : "0.45 0.45 0.45 rg BT /F1 9 Tf 1 0 0 1 48 39 Tm " +
      literal(subject + "    /    " + (i + 1) + " of " + pages.length,true) + " Tj ET\n";
    const stream = (resume?"":header) + pages[i].join("\n") + "\n" + (resume?resumeFooter:footer);
    objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents " + streamId + " 0 R >>");
    objects.push("<< /Length " + stream.length + " >>\nstream\n" + stream + "endstream");
  }
  objects[1] = "<< /Type /Pages /Kids [" + ids.map(id => id + " 0 R").join(" ") + "] /Count " + ids.length + " >>";
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  objects.forEach((obj,i) => {
    offsets.push(pdf.length);
    pdf += (i + 1) + " 0 obj\n" + obj + "\nendobj\n";
  });
  const xref = pdf.length;
  pdf += "xref\n0 " + (objects.length + 1) + "\n0000000000 65535 f \n";
  offsets.slice(1).forEach(offset => { pdf += String(offset).padStart(10,"0") + " 00000 n \n"; });
  pdf += "trailer\n<< /Size " + (objects.length + 1) + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n";
  return new TextEncoder().encode(pdf);
}
export function reportPdfFile(content: string | ReportBlock[], subject: string): File {
  const bytes = reportPdfBytes(content, subject);
  const buffer = new ArrayBuffer(bytes.length); new Uint8Array(buffer).set(bytes);
  return new File([buffer], pdfFileName(subject), { type: "application/pdf" });
}
function triggerDownload(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url; a.download = file.name; a.style.display = "none";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
export async function saveReportPdf(content: string | ReportBlock[], subject: string): Promise<"shared" | "downloaded"> {
  const file = reportPdfFile(content, subject);
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  if (typeof nav.share === "function" && (!nav.canShare || nav.canShare({ files: [file] }))) {
    try {
      await nav.share({ files: [file], title: "MINDPRINT Report: " + subject });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") throw error;
    }
  }
  triggerDownload(file);
  return "downloaded";
}
