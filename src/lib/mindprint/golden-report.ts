import type { CompanyGoldenReport, GoldenFinding, GoldenLeak } from "./types";

/** Convert a Golden Report into a small evidence-preserving company dataset.
 *  Input stays in the browser. No raw PDF or complete file is put in the 8MB vault.
 */
const obj = (v: unknown): Record<string, unknown> => v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : {};
const arr = (v: unknown): unknown[] => Array.isArray(v) ? v : [];
const str = (v: unknown, limit = 1800) => typeof v === "string" ? v.trim().slice(0, limit) : "";
const num = (v: unknown): number | undefined => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v.replace(/[$,]/g, "")) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};
function compactFinding(value: unknown, index: number): GoldenFinding | null {
  const f = obj(value);
  const title = str(f.title ?? f.name ?? f.finding, 250);
  if (!title) return null;
  return {
    id: str(f.id, 80) || "finding-" + (index + 1),
    title, summary: str(f.summary ?? f.description ?? f.rootCause, 1200),
    category: str(f.chapterTitle ?? f.category ?? f.capability_key, 120) || undefined,
    severity: str(f.severity ?? f.confidence, 30) || undefined,
    exposureLow: num(f.exposureLow ?? f.exposure_low),
    exposureHigh: num(f.exposureHigh ?? f.exposure_high),
    verified: typeof f.verified === "boolean" ? f.verified : undefined,
    evidence: arr(f.evidence).slice(0, 8).map(e => str(typeof e === "string" ? e : obj(e).value ?? obj(e).label, 400)).filter(Boolean),
    recommendations: arr(f.recommendations).slice(0, 8).map(e => str(typeof e === "string" ? e : obj(e).title ?? obj(e).rationale, 400)).filter(Boolean),
  };
}
function compactLeak(value: unknown): GoldenLeak | null {
  const l = obj(value);
  const name = str(l.name ?? l.title, 240);
  return name ? {
    name, rootCause: str(l.rootCause ?? l.root_cause, 700) || undefined,
    annualLow: num(l.annualLow ?? l.annual_low),
    annualHigh: num(l.annualHigh ?? l.annual_high),
  } : null;
}
function readStructured(source: unknown, fileName: string): CompanyGoldenReport {
  const outer = obj(source);
  const root = obj(outer.normalized ?? outer.report ?? outer.goldenReport ?? source);
  const rawFindings = arr(root.findings ?? root.reportFindings ?? root.report_findings);
  const chapters = arr(root.chapters);
  let findings = rawFindings.map(compactFinding).filter((f): f is GoldenFinding => !!f);
  if (!findings.length && chapters.length) {
    findings = chapters.flatMap((v, i) => {
      const chapter = obj(v);
      const title = str(chapter.title, 230), summary = str(chapter.verdict, 1100);
      return title && summary ? [{id:"chapter-" + i,title,summary,category:"Chapter",evidence:[],recommendations:arr(obj(chapter.actions).week).map(v=>str(v,400)).filter(Boolean)}] : [];
    });
  }
  const leaks = arr(root.leaks).map(compactLeak).filter((l): l is GoldenLeak => !!l).slice(0,120);
  const executiveSummary = str(root.executiveSummary ?? root.executive_summary ?? root.summary, 9000);
  if (!findings.length && !leaks.length && !executiveSummary) {
    throw new Error("This JSON does not appear to contain Golden Report findings, leaks or an executive summary.");
  }
  return {
    id: "", fileName, sourceType: "json",
    importedAt: new Date().toISOString(),
    title: str(root.title ?? outer.title, 250) || fileName,
    companyName: str(root.companyName ?? root.company_name, 180) || undefined,
    generatedAt: str(root.generatedAt ?? root.generated_at, 80) || undefined,
    executiveSummary,
    exposureLow: num(root.exposureLow ?? root.exposure_low),
    exposureHigh: num(root.exposureHigh ?? root.exposure_high),
    findings: findings.slice(0,150), leaks,
    extractionNote: "Structured fields imported from JSON; numbers and verification labels are taken from the file, not recalculated.",
  };
}

function parseText(text: string, fileName: string, sourceType: "text" | "pdf"): CompanyGoldenReport {
  const clean = text.replace(/\0/g, "").replace(/[ \t]+/g, " ").trim();
  if (clean.length < 90) throw new Error("Not enough readable text. Upload a JSON export or a text-selectable report, not a scanned image.");
  const lines = clean.split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
  const findings: GoldenFinding[] = [];
  const leaks: GoldenLeak[] = [];
  let section = "";
  for (const line of lines) {
    const m = /^(?:finding|issue|risk|observation)\s*(?:#?\d+)?\s*[:–-]\s*(.{8,220})$/i.exec(line);
    if (m && findings.length < 120) { findings.push({id:"text-" + findings.length,title:m[1],summary:"",evidence:[],recommendations:[]});section="finding";continue; }
    const l = /^(?:financial leak|leak)\s*(?:#?\d+)?\s*[:–-]\s*(.{6,220})$/i.exec(line);
    if (l && leaks.length < 80) { leaks.push({name:l[1]}); section="leak";continue; }
    if(section==="finding" && findings.length && findings[findings.length-1].summary.length<1000) {
      findings[findings.length-1].summary += (findings[findings.length-1].summary ? " " : "") + line.slice(0,400);
    }
  }
  return {
    id:"",fileName,sourceType,importedAt:new Date().toISOString(),title:fileName,
    executiveSummary:clean.slice(0,10500),findings,leaks,
    extractionNote: findings.length
      ? "Text extraction: review identified findings before using them for decisions. Financial figures are not inferred."
      : "Text imported, but no structured findings were confidently identified. Use the original Golden Report JSON for structured finding links.",
  };
}

/** Best-effort text extraction for ordinary selectable-text PDFs. No OCR, no external API. */
async function pdfText(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const source = new TextDecoder("latin1").decode(bytes);
  if (!source.startsWith("%PDF-")) throw new Error("Invalid PDF document.");
  const parts: string[] = [];
  const streams = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  const decodeOperators = (value: string) => {
    const blocks = value.match(/BT[\s\S]*?ET/g) ?? [];
    for (const block of blocks) {
      const tokens = block.match(/\((?:\\[\s\S]|[^\\)])*\)|<[0-9a-fA-F]{4,}>/g) ?? [];
      const line = tokens.map(token=>{
        if(token.startsWith("<")){
          const h=token.slice(1,-1);const s: number[]=[];
          for(let i=0;i<h.length-1;i+=2)s.push(parseInt(h.slice(i,i+2),16));
          return new TextDecoder().decode(new Uint8Array(s));
        }
        return token.slice(1,-1).replace(/\\([()\\])/g,"$1").replace(/\\n/g," ").replace(/\\r/g," ");
      }).join(" ");
      if(/[a-zA-Z]{3,}/.test(line))parts.push(line);
    }
  };
  decodeOperators(source);
  let match: RegExpExecArray | null;
  let scanned=0;
  while ((match=streams.exec(source)) && scanned<250) {
    scanned++;
    const start=match.index+match[0].indexOf(match[1]);
    const raw=bytes.slice(start,start+match[1].length);
    const header=source.slice(Math.max(0,match.index-260),match.index);
    try {
      if(/FlateDecode/.test(header) && typeof DecompressionStream!=="undefined") {
        const body=new Blob([raw as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate"));
        decodeOperators(await new Response(body).text());
      } else if (!/\/Filter/.test(header)) decodeOperators(match[1]);
    } catch { /* Unsupported stream; other pages may still yield text. */ }
  }
  const text=parts.join("\n").replace(/[ \t]+/g," ").replace(/\n{3,}/g,"\n\n").trim();
  if (text.length<100 || !/[a-zA-Z]{15,}/.test(text)) {
    throw new Error("This PDF could not be reliably read in the browser. Export the Golden Report as JSON or selectable TXT/Markdown. Scanned PDFs require OCR.");
  }
  return text.slice(0,100000);
}

export async function parseGoldenReportFile(file: File): Promise<CompanyGoldenReport> {
  if(file.size>8_000_000)throw new Error("Golden Report must be 8 MB or smaller.");
  const ext=file.name.split(".").pop()?.toLowerCase();
  if(ext==="json") {
    let parsed: unknown;
    try { parsed=JSON.parse(await file.text()); } catch { throw new Error("Invalid JSON. Export the complete Golden Report JSON."); }
    return readStructured(parsed,file.name);
  }
  if(ext==="txt" || ext==="md") return parseText(await file.text(),file.name,"text");
  if(ext==="pdf") return parseText(await pdfText(file),file.name,"pdf");
  throw new Error("Use a Golden Report JSON, PDF, TXT or Markdown file.");
}

export function goldenMatches(report: CompanyGoldenReport, signals: {label:string;people:string[];records:number}[]) {
  const topics = [
    ["Communication",/communicat|handoff|alignment|response|silo/i],
    ["Decisions",/approv|decision|priorit|escalat|authority/i],
    ["Execution",/workfl|process|operat|ownership|delivery|task|capacity/i],
    ["Leadership",/leader|team|manager|accountab|delegat/i],
    ["Trust",/trust|customer|relationship|partner/i],
  ] as const;
  return report.findings.flatMap(f => {
    const text=f.title+" "+f.summary+" "+(f.category||"");
    const matches=topics.filter(([,re])=>re.test(text)).flatMap(([topic,re])=>
      signals.filter(s=>re.test(s.label)).map(s=>({finding:f,topic,signal:s}))
    );
    return matches.slice(0,3);
  }).slice(0,30);
}
