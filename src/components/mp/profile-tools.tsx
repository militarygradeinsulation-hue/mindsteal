import { useMemo, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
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
import { resumeBlocks, resumeFileName, resumePdfFile, downloadResumeFile } from "@/lib/mindprint/profile-resume-export";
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
  const cues = useMemo(
    () => podcastGuide(mp, duration, angle),
    [mp, duration, angle],
  );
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
          ? "Host notes only\n" +
            c.source.detail +
            "\n" +
            (c.source.url || c.source.sourceName)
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
        <button type="submit">
          {angle && !draft.trim() ? "Clear focus" : "Set focus"}
        </button>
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
            <button
              type="button"
              key={i}
              onClick={() => setIndex(i)}
              aria-pressed={pos === i}
            >
              <span>{clock(c.minute)}</span>
              {c.topic}
            </button>
          ))}
        </nav>
      </div>
      {!cues.some((c) => c.source) && (
        <p>
          These are opening prompts. Add professional sources to get questions
          about specific work.
        </p>
      )}
    </>
  );
}

function Resume({ mp }: { mp: Mindprint }) {
  const [resume] = useState(() => buildResume(mp));
  const [text, setText] = useState(resume.text);
  const [preview, setPreview] = useState(true);
  const [error,setError]=useState("");
  const blocks=useMemo(()=>resumeBlocks(text),[text]);
  const fileName=resumeFileName(mp.subject.name||"Profile");
  const nativePdf=supportsResumePdf(text+" "+mp.subject.name);
  function download() {
    downloadResumeFile(new Blob([text],{type:"text/plain;charset=utf-8"}),fileName+".txt");
  }
  function downloadPdf() {
    try {
      const file=resumePdfFile(text,mp.subject.name);
      downloadResumeFile(file,file.name);
      setError("");
    } catch {
      setError("The PDF could not be saved. Use Print / Save PDF or save the text.");
    }
  }
  function print() {
    const frame = document.createElement("iframe");
    frame.style.cssText =
      "position:fixed;top:0;left:-200vw;width:800px;height:1000px;border:0";
    document.body.appendChild(frame);
    const doc=frame.contentDocument,win=frame.contentWindow;
    if(!doc||!win){frame.remove();setError("Print is not available in this browser. Save the text instead.");return;}
    doc.title=fileName;
    const style=doc.createElement("style");
    style.textContent="@page{margin:18mm}body{margin:0;color:#192634;font:11pt/1.45 Arial,sans-serif;overflow-wrap:anywhere}h1{margin:0;font-size:23pt}h2{break-after:avoid;color:#1a4967;font-size:11pt;letter-spacing:1pt;border-bottom:1px solid #a6bdcc;margin:15pt 0 5pt}h3{break-after:avoid;font-size:11pt;margin:6pt 0 3pt}p{margin:0 0 4pt;white-space:pre-wrap}";
    doc.head.appendChild(style);
    for(const block of blocks){
      const el=doc.createElement(block.kind==="title"?"h1":block.kind==="heading"?"h2":block.kind==="subheading"?"h3":"p");
      el.textContent=block.text;
      doc.body.appendChild(el);
    }
    win.addEventListener("afterprint",()=>setTimeout(()=>frame.remove(),500),{once:true});
    try{win.focus();win.print();}finally{setTimeout(()=>frame.remove(),120000);}
  }
  return (
    <>
      <div className="mp-resume-ready" role="status">
        <div><strong>{resume.hasProfessionalContent?"Résumé generated":"Limited source material"}</strong>
        <p>{resume.hasProfessionalContent?"Created automatically from the saved professional records. Review before sharing.":"The profile is saved, but it contains too few documented professional facts for a complete résumé. No missing facts were invented."}</p></div>
        {resume.hasProfessionalContent&&<span>{resume.sectionCount} sections</span>}
      </div>
      <div className="mp-tools-row">
        <button type="button" className="mp-resume-download" disabled={!text.trim()} onClick={nativePdf?downloadPdf:print}>
          <Download size={15} /> {nativePdf?"Download PDF":"Print / Save PDF"}
        </button>
        <button type="button" onClick={() => setPreview(!preview)}>
          {preview ? "Edit draft" : "Preview"}
        </button>
        <CopyText text={text}/>
        <button type="button" disabled={!text.trim()} onClick={download}>
          <Download size={15}/> Save TXT
        </button>
        {nativePdf&&<button type="button" disabled={!text.trim()} onClick={print}>
          <Printer size={15}/> Print
        </button>}
      </div>
      {error&&<p role="alert">{error}</p>}
      {!nativePdf&&<p className="mp-resume-note">Use browser print to preserve all characters in the name and résumé.</p>}
      <div className="mp-resume-grid">
        {preview ? (
          <article className="mp-paper mp-resume-preview" aria-label="Generated résumé">
            {blocks.map((block,i)=>
              block.kind==="title"?<h2 key={i}>{block.text}</h2>:
              block.kind==="heading"?<h3 key={i}>{block.text}</h3>:
              block.kind==="subheading"?<h4 key={i}>{block.text}</h4>:
              <p key={i}>{block.text}</p>)}
          </article>
        ) : (
          <textarea className="mp-paper" aria-label="Editable résumé" value={text}
            onChange={e=>setText(e.target.value)} spellCheck/>
        )}
        <aside>
          <div className="mp-tools-label">Review before sharing</div>
          <ul>{resume.review.map(r=><li key={r}>{r}</li>)}</ul>
          {resume.refs.length>0&&<details><summary>Review sources ({resume.refs.length})</summary>
            {resume.refs.map((r,i)=><ReferenceLine row={r} key={i}/>)}
          </details>}
          {!resume.hasProfessionalContent&&<p>Add attributable work history to the Mindprint for a fuller draft.</p>}
          <p>Save a copy before closing. Edits stay in this window. Source notes and review prompts are not included in the export.</p>
        </aside>
      </div>
    </>
  );
}

export function ProfileTools({
  mp,
  openResume = false,
}: {
  mp: Mindprint;
  openResume?: boolean;
}) {
  const [mode, setMode] = useState<"podcast" | "resume" | null>(
    openResume ? "resume" : null,
  );
  const podcast = mode === "podcast";
  return (
    <>
      <button
        type="button"
        className="mp-tool-launch"
        onClick={() => setMode("podcast")}
      >
        <Mic size={16} />
        Podcast Mode
      </button>
      <button
        type="button"
        className="mp-tool-launch mp-resume-launch"
        onClick={() => setMode("resume")}
      >
        <FileText size={16} />
        Create résumé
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
                  {podcast
                    ? "The Business Forensic Architect"
                    : "Professional résumé"}
                </div>
                <Dialog.Title>{mp.subject.name}</Dialog.Title>
                <Dialog.Description>
                  {podcast
                    ? "Podcast Mode · Interview guide"
                    : "Automatically generated from saved professional sources · Ready to review"}
                </Dialog.Description>
              </div>
              <Dialog.Close className="mp-tools-close" aria-label="Close">
                <X size={18} />
              </Dialog.Close>
            </header>
            <div className="mp-tools-body">
              {podcast ? (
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
