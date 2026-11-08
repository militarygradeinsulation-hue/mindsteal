import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { BookOpen, Check, Copy, Download, FileText, Loader2, Plus, ShieldCheck, Trash2, WandSparkles } from "lucide-react";
import { toast } from "sonner";
import { readResumeFile, type ResumeReadResult } from "@/lib/mindprint/resume-reader";
import { EMPTY_RESUME_STUDIO, EDITORIAL_BASELINE, RESUME_STUDIO_LIMITS, type ResumeStylePair, type ResumeStyleDraft } from "@/lib/mindprint/resume-studio";
import { readGateToken } from "@/lib/gate-client";
import { audit, setState, useStore } from "@/lib/mindprint/store";

export const Route = createFileRoute("/_app/resume-studio")({
  head: () => ({ meta: [{ title: "Resume Style Studio — MINDPRINT" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: ResumeStudio,
});

const button = "inline-flex min-h-10 items-center justify-center gap-2 border border-amber/50 px-4 py-2 text-sm text-amber hover:bg-amber/10 disabled:opacity-40";
const field = "w-full border border-line-strong bg-panel-2 p-3 text-sm text-foreground outline-none focus:border-amber";
const ident = (prefix: string) => prefix + "_" + crypto.randomUUID();
const safe = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
function saveFile(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function styledResumeHtml(text: string): string {
  const lines = text.split("\n");
  let first = true;
  const body = lines.map(line => {
    const value = line.trim();
    if (!value) return '<div class="gap"></div>';
    const escaped = safe(value);
    if (first) { first = false; return "<h1>" + escaped + "</h1>"; }
    if (/^[A-Z][A-Z0-9 &/,.()'-]{4,}$/.test(value) && value.length < 70 && !/^\d/.test(value)) {
      return "<h2>" + escaped + "</h2>";
    }
    if (/^[•●*-]\s/.test(value)) return '<p class="bullet">• ' + safe(value.replace(/^[•●*-]\s*/, "")) + "</p>";
    return "<p>" + escaped + "</p>";
  }).join("\n");
  return '<!doctype html><html><head><meta charset="utf-8"><title>Mindprint Resume</title><style>' +
    '@page{size:letter;margin:.7in}body{font-family:"Times New Roman",Times,serif;color:#25252c;font-size:10.5pt;line-height:1.35;max-width:7.2in;margin:auto}' +
    'h1{font:700 20pt Times New Roman,Times,serif;text-align:center;letter-spacing:.03em;margin:0 0 5pt}' +
    'h2{font:700 10.5pt Times New Roman,Times,serif;color:#873e58;border-bottom:1px solid #ae788d;margin:13pt 0 6pt;padding-bottom:3pt}' +
    'p{margin:0 0 5pt;white-space:pre-wrap}.bullet{padding-left:13pt;text-indent:-9pt}.gap{height:5pt}' +
    '</style></head><body>' + body + "</body></html>";
}
function downloadWord(text: string) {
  saveFile("mindprint-resume.doc", new Blob([styledResumeHtml(text)], { type: "application/msword" }));
}
function printPdf(text: string) {
  const popup = window.open("", "_blank");
  if (!popup) { toast.error("Allow pop-ups to export a PDF."); return; }
  popup.document.write(styledResumeHtml(text));
  popup.document.close(); popup.focus(); setTimeout(() => popup.print(), 250);
}
async function studioApi(payload: Record<string, unknown>) {
  const headers: Record<string, string> = { "content-type": "application/json" };
  const token = readGateToken();
  if (token) headers["x-mp-gate"] = token;
  const response = await fetch("/api/resume-studio", { method: "POST", headers, body: JSON.stringify(payload) });
  if (!response.ok) throw new Error((await response.text()).slice(0, 250) || "Studio request failed");
  return response.json() as Promise<Record<string, unknown>>;
}

async function extractFull(parsed: ResumeReadResult): Promise<string> {
  // Image-only pages need vision transcription; text-based pages already carry text.
  const missing = parsed.images.map((image, i) => ({ image, i })).filter(x => x.image);
  if (!parsed.text.trim() && !missing.length) throw new Error("The file contains no readable content.");
  if (!missing.length) return parsed.text;
  const pages = parsed.text.split(/(?=\[Page \d+\])/);
  const outputs = await Promise.all(missing.map(async ({ image, i }) => {
    const res = await studioApi({ action: "extract", images: [image] });
    return { index: i + 1, text: String(res.text ?? "") };
  }));
  if (!parsed.text.trim()) return outputs.sort((a, b) => a.index - b.index).map(x => "[Page " + x.index + "]\n" + x.text).join("\n\n");
  // Pages rendered for a paired before/after example should all use visual transcription;
  // for ordinary PDFs, only missing-text pages are rendered.
  if (missing.length === parsed.pageCount) return outputs.sort((a, b) => a.index - b.index).map(x => "[Page " + x.index + "]\n" + x.text).join("\n\n");
  let text = parsed.text;
  for (const output of outputs) if (!text.includes("[Page " + output.index + "]")) text += "\n[Page " + output.index + "]\n" + output.text;
  void pages;
  return text.slice(0, RESUME_STUDIO_LIMITS.maxCharacters);
}
function ResumeStudio() {
  const store = useStore(s => s.resumeStudio ?? EMPTY_RESUME_STUDIO);
  const pairs = store.pairs.filter(p => !p.deletedAt);
  const drafts = store.drafts.filter(d => !d.deletedAt);
  const [busy, setBusy] = useState("");
  const [originalFile, setOriginalFile] = useState<ResumeReadResult | null>(null);
  const [beforeFile, setBeforeFile] = useState<ResumeReadResult | null>(null);
  const [afterFile, setAfterFile] = useState<ResumeReadResult | null>(null);
  const [combined, setCombined] = useState<ResumeReadResult | null>(null);
  const [split, setSplit] = useState(2);
  const [note, setNote] = useState("");
  const [instructions, setInstructions] = useState("");
  const [draftId, setDraftId] = useState("");
  const [editing, setEditing] = useState("");
  const [tab, setTab] = useState<"rewrite" | "examples">("rewrite");
  const input = useRef<HTMLInputElement>(null);
  const pairBefore = useRef<HTMLInputElement>(null);
  const pairAfter = useRef<HTMLInputElement>(null);
  const pairCombined = useRef<HTMLInputElement>(null);
  const activeDraft = drafts.find(x => x.id === draftId) ?? drafts.at(-1);
  const currentText = activeDraft ? (draftId === activeDraft.id ? editing : activeDraft.rewritten) : "";
  const update = (fn: (s: typeof EMPTY_RESUME_STUDIO) => typeof EMPTY_RESUME_STUDIO) =>
    setState(s => ({ ...s, resumeStudio: fn(s.resumeStudio ?? EMPTY_RESUME_STUDIO) }));

  async function load(file: File | undefined, setter: (v: ResumeReadResult) => void, renderAll = false) {
    if (!file) return;
    setBusy("Reading " + file.name);
    try {
      const parsed = await readResumeFile(file, renderAll);
      setter(parsed);
      if (parsed.warning) toast.warning(parsed.warning);
    } catch (error) { toast.error(error instanceof Error ? error.message : "Unable to read file"); }
    finally { setBusy(""); }
  }

  async function addExample() {
    if (pairs.length >= RESUME_STUDIO_LIMITS.maxPairs) { toast.error("Maximum 12 examples. Remove an example first."); return; }
    setBusy("Learning editing pattern");
    try {
      let before = "", after = "", beforeName = "", afterName = "";
      if (combined) {
        if (combined.pageCount < 2 || split < 1 || split >= combined.pageCount) throw new Error("Select a valid point where the before pages end.");
        // Combined scanned PDFs are normally visually rendered page-by-page.
        const first = combined.images.slice(0, split), last = combined.images.slice(split);
        if (first.some(x => !x) || last.some(x => !x)) throw new Error("Re-upload the combined PDF to read all pages.");
        before = String((await studioApi({ action: "extract", images: first })).text ?? "");
        after = String((await studioApi({ action: "extract", images: last })).text ?? "");
        beforeName = combined.name + " · before";
        afterName = combined.name + " · after";
      } else {
        if (!beforeFile || !afterFile) throw new Error("Upload both the before and after documents.");
        before = await extractFull(beforeFile);
        after = await extractFull(afterFile);
        beforeName = beforeFile.name; afterName = afterFile.name;
      }
      if (!before.trim() || !after.trim()) throw new Error("Could not read both example versions.");
      const now = new Date().toISOString();
      const pair: ResumeStylePair = {
        id: ident("rs"), beforeName, afterName, before: before.slice(0, 24000), after: after.slice(0, 24000),
        note: note.slice(0, 500), createdAt: now, updatedAt: now,
      };
      update(s => ({ ...s, pairs: [...s.pairs, pair] }));
      audit("Added private resume editing example", beforeName);
      setBeforeFile(null); setAfterFile(null); setCombined(null); setNote("");
      toast.success("Example saved to this private Mindprint account.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not save example"); }
    finally { setBusy(""); }
  }

  async function rewrite() {
    if (!originalFile) return;
    setBusy("Editing resume");
    try {
      const source = await extractFull(originalFile);
      if (!source.trim()) throw new Error("No readable resume text.");
      const response = await studioApi({ action: "rewrite", original: source, instructions,
        examples: pairs.map(({ before, after, note }) => ({ before, after, note })) });
      const rewritten = String(response.resume ?? "").trim();
      if (!rewritten) throw new Error("No resume generated.");
      const now = new Date().toISOString();
      const draft: ResumeStyleDraft = {
        id: ident("rd"), original: source, sourceName: originalFile.name,
        rewritten, changes: Array.isArray(response.changes) ? response.changes.map(String) : [],
        checks: Array.isArray(response.checks) ? response.checks.map(String) : [],
        createdAt: now, updatedAt: now,
      };
      update(s => ({ ...s, drafts: [...s.drafts.filter(d => !d.deletedAt).slice(-14), draft] }));
      setDraftId(draft.id); setEditing(rewritten);
      audit("Generated resume rewrite", originalFile.name);
      toast.success("Draft ready to review. Verify all factual claims.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not rewrite resume"); }
    finally { setBusy(""); }
  }
  function saveDraft(approved = false) {
    if (!activeDraft || !currentText.trim()) return;
    const now = new Date().toISOString();
    update(s => ({ ...s, drafts: s.drafts.map(d => d.id === activeDraft.id
      ? { ...d, rewritten: currentText.slice(0, 24000), updatedAt: now,
        ...(approved ? { approvedAt: now } : { approvedAt: undefined }) } : d) }));
    audit(approved ? "Approved resume edit" : "Updated resume draft", activeDraft.sourceName);
    toast.success(approved ? "Approved and saved." : "Draft saved.");
  }
  function learnFromCorrection() {
    if (!activeDraft || !currentText.trim()) return;
    if (pairs.length >= RESUME_STUDIO_LIMITS.maxPairs) { toast.error("Remove an older example before teaching another."); return; }
    const now = new Date().toISOString();
    const pair: ResumeStylePair = {
      id: ident("rs"), beforeName: activeDraft.sourceName,
      afterName: activeDraft.sourceName + " · approved edit",
      before: activeDraft.original, after: currentText.slice(0, 24000),
      note: "Editor reviewed and corrected this resume in Mindprint.",
      createdAt: now, updatedAt: now,
    };
    update(s => ({ ...s,
      pairs: [...s.pairs, pair],
      drafts: s.drafts.map(d => d.id === activeDraft.id ? {
        ...d, rewritten: currentText.slice(0, 24000), approvedAt: now, updatedAt: now,
      } : d),
    }));
    audit("Learned from approved resume correction", activeDraft.sourceName);
    toast.success("This approved correction will guide future resume edits.");
  }
  const chooseDraft = (d: ResumeStyleDraft) => { setDraftId(d.id); setEditing(d.rewritten); };
  return <div className="mx-auto max-w-5xl space-y-6">
    <header className="space-y-2">
      <p className="font-mono text-xs uppercase tracking-widest text-amber">MINDPRINT / PROFESSIONAL EDITING DNA</p>
      <h1 className="font-display text-3xl md:text-4xl">Resume Style Studio</h1>
      <p className="max-w-3xl text-sm text-fg-muted">Learn a professional editor’s observable decisions from before-and-after examples. Upload a new resume, produce an evidence-preserving rewrite, and review every draft before export.</p>
      <p className="flex items-center gap-2 text-xs text-fg-dim"><ShieldCheck className="size-4 text-amber" />Private to the currently unlocked Mindprint account. Examples and drafts are not added to public Mindprints.</p>
    </header>

    <nav className="flex flex-wrap gap-2">
      <button className={button} aria-pressed={tab === "rewrite"} onClick={() => setTab("rewrite")}><WandSparkles className="size-4" />Rewrite a resume</button>
      <button className={button} aria-pressed={tab === "examples"} onClick={() => setTab("examples")}><BookOpen className="size-4" />Teach editing style ({pairs.length})</button>
    </nav>

    {tab === "examples" ? <section className="space-y-4 border border-line bg-panel p-5">
      <div><h2 className="font-display text-xl">Before → After training examples</h2><p className="mt-1 text-xs text-fg-muted">Upload separate versions, or a single combined PDF with original pages followed by edited pages. Keep candidates’ permission to process their resumes.</p></div>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-2"><label className="text-xs uppercase text-fg-muted">Original resume</label>
          <input ref={pairBefore} type="file" accept=".pdf,.docx,.txt,.md" className="sr-only" onChange={e => void load(e.target.files?.[0], setBeforeFile)} />
          <button disabled={!!busy} className={button + " w-full"} onClick={() => pairBefore.current?.click()}><Plus className="size-4" />{beforeFile?.name ?? "Upload before version"}</button></div>
        <div className="space-y-2"><label className="text-xs uppercase text-fg-muted">Human-edited resume</label>
          <input ref={pairAfter} type="file" accept=".pdf,.docx,.txt,.md" className="sr-only" onChange={e => void load(e.target.files?.[0], setAfterFile)} />
          <button disabled={!!busy} className={button + " w-full"} onClick={() => pairAfter.current?.click()}><Plus className="size-4" />{afterFile?.name ?? "Upload after version"}</button></div>
      </div>
      <div className="border-t border-line pt-4">
        <p className="mb-2 text-xs text-fg-muted">OR upload one PDF containing both versions</p>
        <input ref={pairCombined} type="file" accept=".pdf" className="sr-only" onChange={e => void load(e.target.files?.[0], setCombined, true)} />
        <button disabled={!!busy} className={button} onClick={() => pairCombined.current?.click()}><FileText className="size-4" />{combined?.name ?? "Upload combined before/after PDF"}</button>
        {combined && <label className="mt-3 block text-sm">The original version ends after page
          <input className={field + " mt-1 max-w-28"} type="number" min={1} max={combined.pageCount - 1} value={split} onChange={e => setSplit(Number(e.target.value))} />
          <span className="ml-2 text-xs text-fg-dim">of {combined.pageCount} pages</span></label>}
      </div>
      <textarea className={field} rows={2} value={note} maxLength={500} onChange={e => setNote(e.target.value)} placeholder="Optional: what did the editor emphasize or change in this example?" />
      <button className={button} disabled={!!busy || !(combined || (beforeFile && afterFile))} onClick={addExample}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}{busy || "Save editing example"}</button>
      <div className="space-y-2"><h3 className="text-sm font-semibold">Saved examples</h3>
        {pairs.length ? pairs.map(p => <div key={p.id} className="flex items-center justify-between gap-3 border border-line p-3 text-sm"><span className="min-w-0 break-words">{p.beforeName} → {p.afterName}<span className="block text-xs text-fg-dim">{p.note || "No editor note"} · {p.before.length.toLocaleString()} / {p.after.length.toLocaleString()} characters</span></span>
          <button title="Delete example" className="p-2 text-fg-muted hover:text-danger" onClick={() => {
            update(s => ({ ...s, pairs: s.pairs.map(x => x.id === p.id ? { ...x, deletedAt: new Date().toISOString(), updatedAt: new Date().toISOString() } : x) }));
          }}><Trash2 className="size-4" /></button></div>) : <p className="text-xs text-fg-dim">No private samples uploaded yet. The built-in editing methodology is active.</p>}
      </div>
      <details className="border-t border-line pt-3 text-sm"><summary className="cursor-pointer text-amber">What Mindprint learned from the three examples</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-fg-muted">{EDITORIAL_BASELINE.map(x => <li key={x}>{x}</li>)}</ul>
      </details>
    </section> : <section className="space-y-4">
      <div className="space-y-3 border border-line bg-panel p-5">
        <h2 className="font-display text-xl">Upload a resume to edit</h2>
        <input ref={input} type="file" accept=".pdf,.docx,.txt,.md" className="sr-only" onChange={e => void load(e.target.files?.[0], setOriginalFile)} />
        <button disabled={!!busy} className={button} onClick={() => input.current?.click()}><Plus className="size-4" />{originalFile?.name ?? "Upload PDF, Word or text resume"}</button>
        <p className="text-xs text-fg-dim">Up to 10 MB / 12 PDF pages. Scanned pages are transcribed with AI. No invented employers, achievements or credentials.</p>
        <textarea className={field} rows={3} maxLength={1000} value={instructions} onChange={e => setInstructions(e.target.value)}
          placeholder="Optional: target job, industry, preferred length, emphasis, or additional editorial instructions..." />
        <button className={button + " w-full sm:w-auto"} disabled={!!busy || !originalFile} onClick={rewrite}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <WandSparkles className="size-4" />}{busy || "Rewrite in learned editing style"}</button>
        <p className="text-xs text-fg-muted">{pairs.length} private before/after examples inform each rewrite. The built-in editorial baseline works without examples.</p>
      </div>
      {!!drafts.length && <div className="space-y-3 border border-line bg-panel p-5">
        <h2 className="font-display text-xl">Review and approve</h2>
        <label className="block text-xs text-fg-muted">Saved drafts
          <select className={field + " mt-1"} value={activeDraft?.id ?? ""} onChange={e => { const d = drafts.find(x => x.id === e.target.value); if (d) chooseDraft(d); }}>
            {drafts.map(d => <option key={d.id} value={d.id}>{d.sourceName} · {new Date(d.createdAt).toLocaleString()}{d.approvedAt ? " (approved)" : ""}</option>)}
          </select>
        </label>
        {activeDraft && <>
          <div className="grid gap-3 md:grid-cols-2">
            <div><h3 className="mb-2 text-sm font-semibold">Original</h3><pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words border border-line p-3 text-xs text-fg-muted">{activeDraft.original}</pre></div>
            <div><h3 className="mb-2 text-sm font-semibold">Edited draft (editable)</h3>
              <textarea className={field + " min-h-96 font-mono text-xs leading-5"} value={currentText}
                onChange={e => { setDraftId(activeDraft.id); setEditing(e.target.value); }} /></div>
          </div>
          {!!activeDraft.changes.length && <div><h3 className="text-xs font-semibold uppercase text-amber">Editorial decisions</h3>
            <ul className="mt-1 list-disc pl-5 text-xs text-fg-muted">{activeDraft.changes.map((c, i) => <li key={i}>{c}</li>)}</ul></div>}
          {!!activeDraft.checks.length && <div role="alert" className="border border-amber/40 p-3"><h3 className="text-xs font-semibold uppercase text-amber">Verify before sending</h3>
            <ul className="mt-2 list-disc pl-5 text-xs text-fg-muted">{activeDraft.checks.map((c, i) => <li key={i}>{c}</li>)}</ul></div>}
          <div className="flex flex-wrap gap-2">
            <button className={button} onClick={() => saveDraft()}><Check className="size-4" />Save changes</button>
            <button className={button} onClick={() => saveDraft(true)}><ShieldCheck className="size-4" />Approve version</button>
            <button className={button} onClick={learnFromCorrection} disabled={pairs.length >= RESUME_STUDIO_LIMITS.maxPairs}><BookOpen className="size-4" />Learn from my correction</button>
            <button className={button} onClick={() => { void navigator.clipboard.writeText(currentText); toast.success("Copied"); }}><Copy className="size-4" />Copy</button>
            <button className={button} onClick={() => downloadWord(currentText)}><Download className="size-4" />Word-compatible</button>
            <button className={button} onClick={() => printPdf(currentText)}><Download className="size-4" />Print to PDF</button>
            <button className={button} onClick={() => saveFile("mindprint-resume.txt", new Blob([currentText], { type: "text/plain;charset=utf-8" }))}>Text</button>
          </div>
          <p className="text-xs text-fg-dim">Edits are proposals, not claims that this is exactly how a particular human would write. Keep human approval in the loop.</p>
        </>}
      </div>}
    </section>}
  </div>;
}
