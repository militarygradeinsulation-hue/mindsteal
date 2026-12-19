import { useEffect, useMemo, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Fingerprint,
  Mic,
  FileText,
  X,
  Copy,
  Printer,
  Download,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  PenLine,
} from "lucide-react";
import type { Mindprint, ResumeDraft } from "@/lib/mindprint/types";
import { readGateToken } from "@/lib/gate-client";
import { podcastGuide } from "@/lib/mindprint/profile-outputs";
import { buildResume, type Reference } from "@/lib/mindprint/profile-resume";
import { prepareIModel, type ModelContext } from "@/lib/mindprint/i-model";
import { resumeFileName, resumePdfFile, downloadResumeFile } from "@/lib/mindprint/profile-resume-export";
import { iModelPdfFile } from "@/lib/mindprint/i-model-pdf";
import { supportsResumePdf } from "@/lib/mindprint/report-mobile-export";
import "./profile-tools.css";

function ReferenceLine({ row }: { row: Reference }) {
  return (
    <div className="mp-ref">
      <p>{row.detail}</p>
      {row.url ? (
        <a href={row.url} target="_blank" rel="noopener noreferrer">
          {row.sourceName}
        </a>
      ) : (
        <span>{row.sourceName}</span>
      )}
    </div>
  );
}
function CopyText({ text }: { text: string }) {
  const [state, set] = useState("");
  return (
    <>
      <button
        type="button"
        disabled={!text.trim()}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            set("Copied");
            setTimeout(() => set(""), 1800);
          } catch {
            set("manual");
          }
        }}
      >
        <Copy size={15} />
        {state === "Copied" ? state : "Copy all"}
      </button>
      {state === "manual" && (
        <textarea
          aria-label="Select and copy text"
          readOnly
          value={text}
          onFocus={(e) => e.currentTarget.select()}
          autoFocus
        />
      )}
    </>
  );
}
function Podcast({ mp }: { mp: Mindprint }) {
  const [duration, setDuration] = useState(30);
  const [index, setIndex] = useState(0);
  const [angle, setAngle] = useState("");
  const [draft, setDraft] = useState("");
  const cues = useMemo(() => podcastGuide(mp, duration, angle), [mp, duration, angle]);
  const pos = Math.min(index, cues.length - 1),
    cue = cues[pos];
  const clock = (minute: number) => String(minute).padStart(2, "0") + ":00";
  const outline = [
    "The Business Forensic Architect",
    mp.subject.name + " · " + duration + " minutes",
    ...cues.map((c) =>
      [
        clock(c.minute) + "   " + c.topic,
        c.question,
        c.follow,
        c.source
          ? "Host notes only\n" + c.source.detail + "\n" + (c.source.url || c.source.sourceName)
          : "",
      ]
        .filter(Boolean)
        .join("\n"),
    ),
  ].join("\n\n");
  return (
    <>
      <div className="mp-tools-row">
        {[15, 30, 60].map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={duration === n}
            onClick={() => {
              setDuration(n);
              setIndex(0);
            }}
          >
            {n} min
          </button>
        ))}
        <CopyText text={outline} />
      </div>
      <form
        className="mp-tools-row"
        onSubmit={(e) => {
          e.preventDefault();
          setIndex(0);
          setAngle(draft.trim());
        }}
      >
        <input
          aria-label="Episode focus"
          maxLength={100}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Optional episode focus"
        />
        <button type="submit">{angle && !draft.trim() ? "Clear focus" : "Set focus"}</button>
      </form>
      <div className="mp-cue-grid">
        <div className="mp-cue" aria-live="polite">
          <div className="mp-tools-label">
            {clock(cue.minute)} · {cue.topic}
          </div>
          <h3>{cue.question}</h3>
          <div className="mp-tools-label">Follow up</div>
          <p>{cue.follow}</p>
          <div className="mp-tools-row">
            <button
              type="button"
              aria-label="Previous question"
              disabled={!pos}
              onClick={() => setIndex(pos - 1)}
            >
              <ChevronLeft size={16} />
            </button>
            <span>
              {pos + 1} of {cues.length}
            </span>
            <button
              type="button"
              disabled={pos === cues.length - 1}
              onClick={() => setIndex(pos + 1)}
            >
              Next question <ChevronRight size={16} />
            </button>
          </div>
          {cue.source && (
            <details>
              <summary>Host notes and source</summary>
              <ReferenceLine row={cue.source} />
            </details>
          )}
        </div>
        <nav aria-label="Episode outline">
          {cues.map((c, i) => (
            <button type="button" key={i} onClick={() => setIndex(i)} aria-pressed={pos === i}>
              <span>{clock(c.minute)}</span>
              {c.topic}
            </button>
          ))}
        </nav>
      </div>
      {!cues.some((c) => c.source) && (
        <p>
          These are opening prompts. Add professional sources to get questions about specific work.
        </p>
      )}
    </>
  );
}

function resumeRows(text: string) {
  // Section-aware rendering for the preview and print views.
  let section = "";
  return text.split("\n").map((line, i) => {
    const heading = i > 0 && /^[A-Z][A-Z &]{3,45}$/.test(line.trim());
    if (heading) section = line.trim();
    const kind = !i
      ? "name"
      : heading
        ? "heading"
        : !line.trim()
          ? "gap"
          : /^\s*[•\-*]\s+/.test(line)
            ? "bullet"
            : section === "PROFESSIONAL EXPERIENCE" || section === "EDUCATION"
              ? "role"
              : "text";
    return { kind, line: kind === "bullet" ? line.replace(/^\s*[•\-*]\s+/, "") : line };
  });
}

function Resume({ mp, save }: { mp: Mindprint; save?: (id: string, draft: ResumeDraft) => void }) {
  const saved = mp.resumeDraft;
  const [text, setText] = useState(saved?.text ?? "");
  const [checks, setChecks] = useState<string[]>(saved?.checks ?? []);
  const [refs, setRefs] = useState<Reference[]>(saved?.refs ?? []);
  const [origin, setOrigin] = useState<ResumeDraft["origin"] | null>(saved?.origin ?? null);
  const [editedAt, setEditedAt] = useState(saved?.editedAt);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dirty, setDirty] = useState(false);
  const fallback = useMemo(() => buildResume(mp), [mp]);
  const fileName = resumeFileName(mp.subject.name || "Profile");
  const persist = (draft: ResumeDraft) => save?.(mp.id, draft);
  // Edits save to the Mindprint shortly after typing stops.
  useEffect(() => {
    if (!dirty) return;
    const id = setTimeout(() => {
      const now = new Date().toISOString();
      persist({
        text,
        origin: origin ?? "records",
        generatedAt: saved?.generatedAt,
        updatedAt: now,
        editedAt: now,
        checks,
        refs,
      });
      setEditedAt(now);
      setDirty(false);
    }, 700);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty, text]);
  async function create() {
    if (editedAt && text.trim() && !confirm("Replace your edited résumé with a new draft from this Mindprint?")) return;
    setBusy(true);
    setError("");
    try {
      const headers: Record<string, string> = { "content-type": "application/json" };
      const token = readGateToken();
      if (token) headers["x-mp-gate"] = token;
      const response = await fetch("/api/resume-studio", {
        method: "POST",
        headers,
        body: JSON.stringify({ action: "generate", mindprintId: mp.id }),
      });
      if (!response.ok) throw new Error((await response.text()).slice(0, 240) || "Could not write the résumé.");
      const body = (await response.json()) as { draft?: ResumeDraft };
      if (!body.draft?.text) throw new Error("Could not write the résumé.");
      const draft: ResumeDraft = { ...body.draft, editedAt: undefined };
      setText(draft.text);
      setChecks(draft.checks);
      setRefs(draft.refs);
      setOrigin("generated");
      setEditedAt(undefined);
      setEditing(false);
      setDirty(false);
      persist(draft);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not write the résumé.");
    } finally {
      setBusy(false);
    }
  }
  function startFromRecords() {
    const now = new Date().toISOString();
    setText(fallback.text);
    setChecks(fallback.review.slice(1));
    setRefs(fallback.refs);
    setOrigin("records");
    setEditing(true);
    persist({ text: fallback.text, origin: "records", updatedAt: now, checks: fallback.review.slice(1), refs: fallback.refs });
  }
  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    a.download = fileName + ".txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  // A selectable-text PDF without a print dialog when every character fits the PDF font.
  const nativePdf = supportsResumePdf(text + " " + mp.subject.name);
  function downloadPdf() {
    try {
      const file = resumePdfFile(text, mp.subject.name);
      downloadResumeFile(file, file.name);
      setError("");
    } catch {
      setError("The PDF could not be saved. Use Print or save the text.");
    }
  }
  function print() {
    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;top:0;left:-200vw;width:800px;height:1000px;border:0";
    document.body.appendChild(frame);
    const doc = frame.contentDocument!,
      win = frame.contentWindow!;
    doc.title = fileName;
    const style = doc.createElement("style");
    style.textContent =
      "@page{margin:16mm}body{margin:0;color:#192634;font:10.5pt/1.45 Arial,sans-serif;overflow-wrap:anywhere}h1{margin:0;font-size:22pt}h2{break-after:avoid;color:#1a4967;font-size:10.5pt;letter-spacing:1pt;border-bottom:1px solid #a6bdcc;margin:14pt 0 5pt}p{margin:0;white-space:pre-wrap}p.role{font-weight:700;margin-top:6pt}p.bullet{padding-left:12pt;text-indent:-9pt}p.bullet::before{content:'• '}br{line-height:.6}";
    doc.head.appendChild(style);
    resumeRows(text.trim()).forEach(({ kind, line }) => {
      const el = doc.createElement(kind === "name" ? "h1" : kind === "heading" ? "h2" : kind === "gap" ? "br" : "p");
      if (kind === "role" || kind === "bullet") el.className = kind;
      el.textContent = line;
      doc.body.appendChild(el);
    });
    win.addEventListener("afterprint", () => setTimeout(() => frame.remove(), 500), { once: true });
    try {
      win.focus();
      win.print();
    } finally {
      setTimeout(() => frame.remove(), 120000);
    }
  }
  const has = !!text.trim();
  const status = busy
    ? "Writing a full résumé from this Mindprint…"
    : !has
      ? ""
      : dirty
        ? "Saving…"
        : editedAt
          ? "Edited and saved to this Mindprint"
          : origin === "generated"
            ? "Created from this Mindprint · edit anything, it saves automatically"
            : "Saved to this Mindprint";
  return (
    <>
      <div className="mp-tools-row">
        <button type="button" className="mp-resume-create" onClick={create} disabled={busy}>
          <Sparkles size={15} />
          {busy ? "Writing…" : has && origin === "generated" ? "Recreate résumé" : "Create full résumé"}
        </button>
        <button type="button" disabled={!has || busy} onClick={() => setEditing(!editing)}>
          <PenLine size={15} />
          {editing ? "Done editing" : "Edit"}
        </button>
        <CopyText text={text} />
        <button type="button" disabled={!has} onClick={download}>
          <Download size={15} />
          Save TXT
        </button>
        {nativePdf && (
          <button type="button" disabled={!has} onClick={downloadPdf}>
            <Download size={15} />
            Download PDF
          </button>
        )}
        <button type="button" disabled={!has} onClick={print}>
          <Printer size={15} />
          {nativePdf ? "Print" : "Print / Save PDF"}
        </button>
      </div>
      {(status || error) && (
        <p className={error ? "mp-resume-status mp-resume-error" : "mp-resume-status"} role="status">
          {error || status}
        </p>
      )}
      <div className="mp-resume-grid">
        {!has ? (
          <div className="mp-paper mp-resume-empty">
            <h3>One click, full résumé</h3>
            <p>
              Mindprint writes a complete résumé for {mp.subject.name || "this person"} from the
              profile’s confirmed sources: summary, skills, experience with results, education and
              certifications. Every line stays editable after.
            </p>
            <button type="button" className="mp-resume-create" onClick={create} disabled={busy}>
              <Sparkles size={16} />
              {busy ? "Writing…" : "Create full résumé"}
            </button>
            <button type="button" className="mp-resume-link" onClick={startFromRecords} disabled={busy}>
              Or start from saved records only
            </button>
          </div>
        ) : editing ? (
          <textarea
            className="mp-paper"
            aria-label="Editable résumé"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setDirty(true);
            }}
            spellCheck
            autoFocus
          />
        ) : (
          <article
            className="mp-paper mp-resume-paper"
            onDoubleClick={() => setEditing(true)}
            title="Double-click to edit"
          >
            {resumeRows(text).map(({ kind, line }, i) =>
              kind === "name" ? (
                <h2 key={i}>{line}</h2>
              ) : kind === "heading" ? (
                <h3 key={i}>{line}</h3>
              ) : kind === "gap" ? (
                <div key={i} className="mp-resume-gap" />
              ) : (
                <p key={i} className={"mp-resume-" + kind}>
                  {line}
                </p>
              ),
            )}
          </article>
        )}
        <aside>
          <div className="mp-tools-label">Check before you share</div>
          <ul>
            <li>Add the preferred email and phone number.</li>
            {(has ? checks : fallback.review.slice(1)).map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
          {refs.length > 0 && (
            <details>
              <summary>Sources used ({refs.length})</summary>
              {refs.map((r, i) => (
                <ReferenceLine row={r} key={i} />
              ))}
            </details>
          )}
          <p>
            Only facts found in this Mindprint’s confirmed sources are used. Figures and dates that
            are not in a source are removed and listed above. The résumé is saved with this profile
            and is never part of a shared report.
          </p>
        </aside>
      </div>
    </>
  );
}

function IModel({ mp, readContext }: { mp: Mindprint; readContext?: () => ModelContext }) {
  const [format, setFormat] = useState<"pdf" | "txt" | "json">("pdf");
  const archive = format === "json";
  const setArchive = (on: boolean) => setFormat(on ? "json" : "txt");
  const [privateOn, setPrivate] = useState(false);
  const [self, setSelf] = useState(false);
  const [extra, setExtra] = useState("");
  const [timestamp] = useState(() => new Date().toISOString());
  const [preview, setPreview] = useState(false);
  const [context] = useState(() => readContext?.() ?? {});
  const prepare = useMemo(
    () => prepareIModel(mp, context, privateOn, timestamp),
    [mp, context, privateOn, timestamp],
  );
  const { file, filename, data, withheld } = useMemo(
    () => prepare({ archive, self, extra }),
    [prepare, archive, self, extra],
  );
  const pdf = useMemo(() => format === "pdf" ? iModelPdfFile(data as unknown as Record<string, unknown>, filename) : null, [format, data, filename]);
  const bytes = pdf ? pdf.size : new Blob([file]).size;
  const shownName = pdf ? pdf.name : filename;
  const prompt = self
    ? "Use my attached I Model to personalize this conversation. Check with me before assuming a preference or goal."
    : "Use the attached I Model as context for this person. Cite the evidence and flag anything I should confirm.";
  function download() {
    if (pdf) { downloadResumeFile(pdf, pdf.name); return; }
    const element = document.createElement("a");
    const url = URL.createObjectURL(
      new Blob([file], {
        type: archive ? "application/json;charset=utf-8" : "text/plain;charset=utf-8",
      }),
    );
    element.href = url;
    element.download = filename;
    document.body.appendChild(element);
    element.click();
    element.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  return (
    <>
      <div className="im-stats">
        {[
          [data.sources.length, "Sources"],
          [data.evidence.length, "Passages"],
          [data.lifeTrail.length, "Life events"],
          [data.hypotheses.length, "Hypotheses"],
        ].map(([n, label]) => (
          <div key={label}>
            <strong>{n}</strong>
            {label}
          </div>
        ))}
      </div>
      <div className="im-layout">
        <section className="im-options">
          <div className="mp-tools-row" role="group" aria-label="Whose profile is this?">
            <button type="button" aria-pressed={self} onClick={() => setSelf(true)}>
              This is me
            </button>
            <button type="button" aria-pressed={!self} onClick={() => setSelf(false)}>
              Someone else
            </button>
          </div>
          <div className="mp-tools-row" role="group" aria-label="File format">
            <button type="button" aria-pressed={format === "pdf"} onClick={() => setFormat("pdf")}>
              Readable · PDF
            </button>
            <button type="button" aria-pressed={format === "txt"} onClick={() => setArchive(false)}>
              Chat context · TXT
            </button>
            <button type="button" aria-pressed={archive} onClick={() => setArchive(true)}>
              Deep context · JSON
            </button>
          </div>
          <p>
            {archive
              ? "Includes original source text and structured evidence. Sources may contain personal or third-party details. Review before sharing."
              : format === "pdf"
                ? "A formatted document to read, print or attach: profile, formula, Life Trail, interpretations with their passages, and the source index."
                : "Includes the saved profile, career history, timeline, cited passages and interpretations to check."}
          </p>
          <label className="im-extra">
            Additional context
            <textarea
              rows={3}
              value={extra}
              onChange={(e) => setExtra(e.target.value)}
              placeholder={
                self
                  ? "My current goals, how I like answers, recent changes…"
                  : "What should the assistant know about your work together?"
              }
            />
          </label>
          <label className="im-private">
            <input
              type="checkbox"
              checked={privateOn}
              onChange={(e) => setPrivate(e.target.checked)}
            />
            <span>
              Include private context
              <small>
                {" "}
                Life Trail notes, decisions, meeting evidence, comments and chat memories for this
                person. Only include information you have permission to share.
              </small>
            </span>
          </label>
        </section>
        <aside className="im-help">
          <div className="mp-tools-label">Use in an AI chat</div>
          <p>Attach the file to your conversation and send this message.</p>
          <blockquote>{prompt}</blockquote>
          <div className="mp-tools-row">
            <CopyText text={prompt} />
            <span>Starter prompt</span>
          </div>
          <p>
            Attach it again in a new chat if needed. Download a fresh copy after changes. Mindprint
            sends nothing to an AI service during export.
          </p>
        </aside>
      </div>
      {withheld > 0 && (
        <p role="status" className="im-withheld">
          {withheld === 1 ? "1 private note was" : withheld + " private notes were"} left out
          because {withheld === 1 ? "it mentions" : "they mention"} health, family, beliefs, legal
          or money matters. Those stay in your vault unless the I Model describes you.
        </p>
      )}
      {!data.sources.length && (
        <p role="status">
          Only saved details are available. Add a source to give the assistant evidence.
        </p>
      )}
      <div className="mp-tools-row">
        <button type="button" className="im-download" onClick={download}>
          <Download size={16} /> Download I Model
        </button>
        <button type="button" aria-expanded={preview} onClick={() => setPreview(!preview)}>
          {preview ? "Hide preview" : "Preview file"}
        </button>
        <span>
          {shownName} ·{" "}
          {bytes < 1048576 ? Math.ceil(bytes / 1024) + " KB" : (bytes / 1048576).toFixed(1) + " MB"}
        </span>
      </div>
      {preview && (
        <textarea aria-label="I Model file preview" readOnly className="im-preview" value={file} />
      )}
    </>
  );
}

export function ProfileTools({
  readContext,
  mp,
  openResume = false,
  saveResume,
}: {
  mp: Mindprint;
  readContext?: () => ModelContext;
  openResume?: boolean;
  /** Stores an edited résumé with the Mindprint in the owner's vault. */
  saveResume?: (id: string, draft: ResumeDraft) => void;
}) {
  const [mode, setMode] = useState<"podcast" | "resume" | "model" | null>(
    openResume ? "resume" : null,
  );
  const podcast = mode === "podcast";
  return (
    <>
      <button type="button" className="mp-tool-launch" onClick={() => setMode("podcast")}>
        <Mic size={16} />
        Podcast Mode
      </button>
      <button
        type="button"
        className="mp-tool-launch mp-resume-launch"
        onClick={() => setMode("resume")}
      >
        <FileText size={16} />
        Build résumé
      </button>
      <button type="button" className="mp-tool-launch im-launch" onClick={() => setMode("model")}>
        <Fingerprint size={16} /> I Model
      </button>
      <Dialog.Root
        open={!!mode}
        onOpenChange={(v) => {
          if (!v) setMode(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="mp-tools-shade" />
          <Dialog.Content
            className="mp-tools-dialog"
            onOpenAutoFocus={(e) => {
              e.preventDefault();
              (e.target as HTMLElement)
                .querySelector<HTMLButtonElement>(".mp-tools-close")
                ?.focus();
            }}
          >
            <header>
              <div>
                <div className="mp-tools-label">
                  {mp.demo ? "Demo · " : ""}
                  {mode === "model"
                    ? "I Model · Portable AI context"
                    : podcast
                      ? "The Business Forensic Architect"
                      : "Professional résumé"}
                </div>
                <Dialog.Title>{mp.subject.name}</Dialog.Title>
                <Dialog.Description>
                  {mode === "model"
                    ? "Create a personal context file for ChatGPT or another AI assistant."
                    : podcast
                      ? "Podcast Mode · Interview guide"
                      : "Editable draft · Check the sources with the candidate"}
                </Dialog.Description>
              </div>
              <Dialog.Close className="mp-tools-close" aria-label="Close">
                <X size={18} />
              </Dialog.Close>
            </header>
            <div className="mp-tools-body">
              {mode === "model" ? (
                <IModel key={mp.id} mp={mp} readContext={readContext} />
              ) : podcast ? (
                <Podcast key={mp.id} mp={mp} />
              ) : (
                <Resume key={mp.id} mp={mp} save={saveResume} />
              )}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
