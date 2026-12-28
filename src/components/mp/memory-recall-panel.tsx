import { useMemo, useState, type CSSProperties } from "react";
import { useStore } from "@/lib/mindprint/store";
import { recallProfileIndex, recallProfile } from "@/lib/mindprint/memory-recall";
import type { Mindprint } from "@/lib/mindprint/types";
import "./memory-recall-panel.css";

export function MemoryRecallPanel({ mp, onAsk }: { mp: Mindprint; onAsk?: (question: string) => void }) {
  const memories = useStore(s => s.memories);
  const index = useMemo(() => recallProfileIndex(mp, memories ?? []), [mp, memories]);
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const result = useMemo(() => recallProfile(index, query), [index, query]);
  const rows = [
    ...result.evidence.map(h => ({ key: "e:" + h.record.id, title: h.record.sourceName, body: h.record.rawExcerpt, date: h.record.date, url: h.record.sourceUrl, kind: "SOURCE EXCERPT", terms: h.terms, score: h.score, observation: h.record.observationType })),
    ...result.notes.map(h => ({ key: "m:" + h.record.id, title: h.record.ask, body: h.record.learned, date: h.record.at, url: undefined, kind: "CHAT NOTE · NOT EVIDENCE", terms: h.terms, score: h.score, observation: undefined })),
  ];
  const active = rows.find(r => r.key === selected);
  const high = Math.max(1, ...rows.map(r => r.score));
  return <section className="mp-memory" aria-label="Profile memory recall">
    <header><div><small>MEMORY / RETRIEVAL ENGINE</small><h3>Living memory</h3></div><span>PRIVATE VAULT</span></header>
    <div className="mp-memory-metrics">
      {[["SOURCE EXCERPTS", index.evidence.length], ["SOURCE DOCUMENTS", index.sources], ["CHAT NOTES", index.notes.length], ["RETURNED", rows.length]].map(([label, value]) => <div key={label}><small>{label}</small><strong>{value}</strong></div>)}
    </div>
    <form onSubmit={e => { e.preventDefault(); setQuery(input.trim()); setSelected(null); setRevision(n => n + 1); }}>
      <input aria-label="Search the selected person's memory" placeholder="Search a topic, decision, source or previous question…" value={input} maxLength={2500} onChange={e => setInput(e.target.value)} />
      <button type="submit">Recall</button>
      <button type="button" onClick={() => { setInput(""); setQuery(""); setSelected(null); }}>Reset</button>
    </form>
    <div className="mp-memory-status" role="status">{query ? "Query: " + query + " · " + rows.length + " returned" : "Browse recent saved records · submit a query to rank relevance"} <span>LOCAL TOPIC + WORD MATCH</span></div>
    <div className="mp-memory-body">
      <div className="mp-memory-list" key={revision}>
        {rows.length ? rows.map(r => <button type="button" key={r.key} aria-pressed={selected === r.key} onClick={() => setSelected(r.key)}>
          <i className={r.kind.startsWith("CHAT") ? "mp-memory-note-dot" : "mp-memory-evidence-dot"} aria-hidden="true"/>
          <div><small>{r.kind}</small><strong>{r.title}</strong><span>{r.terms.length ? r.terms.join(" · ") : r.date || "No date recorded"}</span></div>
          <b style={{ "--recall-width": (r.score / high * 100) + "%" } as CSSProperties} aria-hidden="true"/>
        </button>) : <p>{query ? "No matching records. Try a different term." : "No saved evidence or conversation notes yet."}</p>}
      </div>
      <article className="mp-memory-detail">
        {active ? <><small>{active.kind}</small><h4>{active.title}</h4><p>{active.body}</p><small>{active.observation ? active.observation + " · source record date " : "Saved chat · "}{active.date || "Unknown"}</small>
          {active.url && /^https?:\/\//i.test(active.url) && <a href={active.url} target="_blank" rel="noreferrer">Open source</a>}
          {active.terms.length > 0 && <p className="mp-memory-terms">Matched terms: {active.terms.join(", ")}</p>}
        </> : <p>Select a returned record to inspect its saved excerpt or conversation note. Selecting a record does not reposition the brain camera.</p>}
      </article>
    </div>
    <footer><span>Conversation notes are not facts. Related-topic matches are not proof of a relationship, a contradiction, or neural activity.</span>{query && onAsk && <button type="button" onClick={() => onAsk(query)}>Ask Analyst</button>}</footer>
  </section>;
}
