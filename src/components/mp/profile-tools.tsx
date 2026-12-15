import { useMemo, useState } from "react";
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
} from "lucide-react";
import type { Mindprint } from "@/lib/mindprint/types";
import { podcastGuide } from "@/lib/mindprint/profile-outputs";
import { buildResume, type Reference } from "@/lib/mindprint/profile-resume";
import { prepareIModel, type ModelContext } from "@/lib/mindprint/i-model";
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

function Resume({ mp }: { mp: Mindprint }) {
  const [resume] = useState(() => buildResume(mp));
  const [text, setText] = useState(resume.text);
  const [preview, setPreview] = useState(false);
  const fileName =
    (mp.subject.name || "Profile")
      .replace(/[^\p{L}\p{N} ]/gu, "")
      .trim()
      .replace(/\s+/g, "_") + "_Resume";
  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    a.download = fileName + ".txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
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
      "@page{margin:18mm}body{margin:0;color:#192634;font:11pt/1.45 Arial,sans-serif;overflow-wrap:anywhere}h1{margin:0;font-size:23pt}h2{break-after:avoid;color:#1a4967;font-size:11pt;letter-spacing:1pt;border-bottom:1px solid #a6bdcc;margin:16pt 0 5pt}p{margin:0;white-space:pre-wrap}br{line-height:.65}";
    doc.head.appendChild(style);
    text
      .trim()
      .split("\n")
      .forEach((line, i) => {
        const el = doc.createElement(
          !i ? "h1" : !line.trim() ? "br" : /^[A-Z][A-Z &]{3,45}$/.test(line) ? "h2" : "p",
        );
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
  return (
    <>
      <div className="mp-tools-row">
        <button type="button" onClick={() => setPreview(!preview)}>
          {preview ? "Edit draft" : "Preview"}
        </button>
        <CopyText text={text} />
        <button type="button" disabled={!text.trim()} onClick={download}>
          <Download size={15} />
          Save TXT
        </button>
        <button type="button" disabled={!text.trim()} onClick={print}>
          <Printer size={15} />
          Print / Save PDF
        </button>
      </div>
      <div className="mp-resume-grid">
        {preview ? (
          <article className="mp-paper">
            {text
              .split("\n")
              .map((s, i) =>
                !i ? (
                  <h2 key={i}>{s}</h2>
                ) : /^[A-Z][A-Z &]{3,45}$/.test(s) ? (
                  <h3 key={i}>{s}</h3>
                ) : (
                  <p key={i}>{s || " "}</p>
                ),
              )}
          </article>
        ) : (
          <textarea
            className="mp-paper"
            aria-label="Editable résumé"
            value={text}
            onChange={(e) => setText(e.target.value)}
            spellCheck
          />
        )}
        <aside>
          <div className="mp-tools-label">Before you share</div>
          <ul>
            {resume.review.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
          {resume.refs.length ? (
            <details>
              <summary>Review sources ({resume.refs.length})</summary>
              {resume.refs.map((r, i) => (
                <ReferenceLine row={r} key={i} />
              ))}
            </details>
          ) : (
            <p>
              For a fuller draft, scan the person’s professional profile or paste their work history
              in New Scan.
            </p>
          )}
          <p>
            Save a copy before closing. Edits stay in this window. Only the draft goes into your
            export.
          </p>
        </aside>
      </div>
    </>
  );
}

function IModel({ mp, readContext }: { mp: Mindprint; readContext?: () => ModelContext }) {
  const [archive, setArchive] = useState(false);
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
  const bytes = new Blob([file]).size;
  const prompt = self
    ? "Use my attached I Model to personalize this conversation. Check with me before assuming a preference or goal."
    : "Use the attached I Model as context for this person. Cite the evidence and flag anything I should confirm.";
  function download() {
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
            <button type="button" aria-pressed={!archive} onClick={() => setArchive(false)}>
              Chat context · TXT
            </button>
            <button type="button" aria-pressed={archive} onClick={() => setArchive(true)}>
              Deep context · JSON
            </button>
          </div>
          <p>
            {archive
              ? "Includes original source text and structured evidence. Sources may contain personal or third-party details. Review before sharing."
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
          {filename} ·{" "}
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
}: {
  mp: Mindprint;
  readContext?: () => ModelContext;
  openResume?: boolean;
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
                <Resume key={mp.id} mp={mp} />
              )}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
