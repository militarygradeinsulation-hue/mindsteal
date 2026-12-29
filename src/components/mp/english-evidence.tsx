import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { englishEvidenceBatch, needsEnglishTranslation, guessSourceLanguage, SOURCE_LANGUAGES, translateEvidenceLocally, type SourceLanguage } from "@/lib/mindprint/english-evidence";
import { readableReportEvidence, readableReportIndicator } from "@/lib/mindprint/report-evidence-display";

const EnglishCopy = createContext<Record<string, string> | null>(null);

/** One explicitly requested, bounded translation call; no rescanning or source mutation. */
export function EnglishEvidenceProvider({ passages, children, allowTranslation = true }: { passages: string[]; children: ReactNode; allowTranslation?: boolean }) {
  const inherited = useContext(EnglishCopy);
  const [translated, setTranslated] = useState<Record<string,string>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const batch = useMemo(() => englishEvidenceBatch(passages.filter(text => !translated[text.trim()])), [passages, translated]);
  const suggested = batch.map(guessSourceLanguage).find(Boolean);
  const [chosenLanguage, setChosenLanguage] = useState<SourceLanguage | "">("");
  const language = chosenLanguage || suggested || "";
  const group = batch.filter(text => !guessSourceLanguage(text) || guessSourceLanguage(text) === language);
  if (inherited) return <>{children}</>;
  return <EnglishCopy.Provider value={translated}>
    {allowTranslation && batch.length > 0 && <section className="no-print mb-3 flex flex-wrap items-center justify-between gap-2 rounded border border-line px-3 py-2 text-xs text-fg-muted">
      <span>Some saved source passages are in another language. Translate the reading copy on this device without altering the evidence.</span>
      <label className="flex items-center gap-1">Source language <select className="rounded border border-line bg-panel px-2 py-1" value={language} disabled={busy} onChange={e => setChosenLanguage(e.target.value as SourceLanguage)}><option value="">Choose language</option>{Object.entries(SOURCE_LANGUAGES).map(([code,name])=><option key={code} value={code}>{name}</option>)}</select></label>
      <button type="button" disabled={busy || !language || !group.length} className="rounded border border-amber/50 px-3 py-1.5 text-amber disabled:opacity-50"
        onClick={async () => {
          setBusy(true); setNotice("");
          try {
            if (!language) return;
            const result = await translateEvidenceLocally(group, language);
            setTranslated(old => ({ ...old, ...result }));
            setChosenLanguage("");
            setNotice(Object.keys(result).length ? "English translations loaded. Original source excerpts remain available for verification." : "No validated English translations returned. The original remains available.");
          } catch { setNotice("On-device translation is unavailable in this browser. Open the profile in a browser with local Translator support. No source evidence was sent to a remote service."); }
          finally { setBusy(false); }
        }}>{busy ? "Translating…" : "Translate saved evidence to English"}</button>
      {notice && <span role="status" className="w-full">{notice}</span>}
    </section>}
    {children}
  </EnglishCopy.Provider>;
}

/** English is the reading language; original quotations remain in a separate disclosure. */
export function EnglishEvidenceText({ text, indicator = false, quoted = false }: { text: string; indicator?: boolean; quoted?: boolean }) {
  const translations = useContext(EnglishCopy);
  const [showOriginal, setShowOriginal] = useState(false);
  const format = indicator ? readableReportIndicator : readableReportEvidence;
  const summary = /^“([\s\S]+)” — (.+)$/.exec(text);
  const original = summary?.[1] ?? text;
  const source = summary ? " — " + summary[2] : "";
  if (!needsEnglishTranslation(original)) return <>{quoted ? "“" : ""}{format(text)}{quoted ? "”" : ""}</>;
  const copy = translations?.[original.trim()];
  return <span>
    {copy ? <>{format(copy)} <span className="text-[10px] text-fg-dim">(English translation)</span>{source}</> : <span>Non-English source excerpt. English translation not available yet.{source}</span>}
    <br/><span className="group inline-block text-[10px] text-fg-muted"><button type="button" className="underline" onClick={() => setShowOriginal(open => !open)} aria-expanded={showOriginal}>Original source text</button>{showOriginal && <span className="block whitespace-pre-wrap break-words">{format(original)}</span>}</span>
  </span>;
}
