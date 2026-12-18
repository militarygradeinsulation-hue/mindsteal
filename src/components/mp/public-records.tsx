import { useState } from "react"
import { records, type Candidate, type RecordKind } from "@/lib/mindprint/public-records"
import { samePublicUrl, type ReviewedExpansion } from "@/lib/mindprint/source-candidate-review"

const kinds:RecordKind[]=["Bluesky","Hacker News","Mentions","Publications"]
const control="rounded border border-line-strong bg-panel-2 px-3 py-2 text-sm disabled:opacity-50"
export function PublicRecords({name,sources,add}:{name:string;sources:ReviewedExpansion[];add:(source:ReviewedExpansion)=>void}){
  const [kind,choose]=useState<RecordKind>("Bluesky")
  const [query,setQuery]=useState("")
  const [rows,setRows]=useState<Candidate[]>([])
  const [next,setNext]=useState("")
  const [busy,setBusy]=useState(false)
  const [status,report]=useState("")
  const [filter,setFilter]=useState("")
  const account=kind==="Bluesky"||kind==="Hacker News"
  const term=(account?query:name).trim().replace(/^@/,"")
  function reset(){setNext("");setRows([]);report("");setFilter("")}
  async function search(cursor=""){
    if(!term || (!account && term.split(/\s+/).length<2)){report("Enter a full name above or supply an account handle.");return}
    if(!cursor) reset()
    setBusy(true)
    try{
      const data=await records(kind,term,cursor)
      const merged=new Map((cursor?rows:[]).map(r=>[r.url,r] as const))
      for(const row of data.rows) merged.set(row.url,row)
      setRows([...merged.values()])
      setNext(data.next)
      report(merged.size+" candidates loaded. "+(data.next?"More pages available.":"End of available results."))
    }catch{report("Could not load this page. Check the account or retry later. You can also paste source text below.")}
    finally{setBusy(false)}
  }
  const visible=rows.filter(r=>(r.text+" "+r.caption+" "+r.label).toLowerCase().includes(filter.trim().toLowerCase()))
  return <details className="mb-5 rounded-lg border border-line p-4 text-sm">
    <summary className="cursor-pointer font-medium text-amber">Find public posts, replies & papers</summary>
    <p className="my-3 text-xs text-fg-muted">Search sends the displayed name or handle to the selected public service. Mentions searches Bluesky. Publications searches Crossref. Check identity, authorship and context before adding a source. Results are partial.</p>
    <div className="flex flex-wrap items-center gap-2">
      <select aria-label="Public service" className={control} disabled={busy} value={kind} onChange={e=>{choose(e.target.value as RecordKind);setQuery("");reset()}}>{kinds.map(k=><option key={k}>{k}</option>)}</select>
      {account?<input className={control+" min-w-0 flex-1"} aria-label="Account" disabled={busy} value={query} placeholder={kind==="Bluesky"?"handle.bsky.social":"Username"} onChange={e=>{setQuery(e.target.value);reset()}}/>:<span>{term||"Enter full name above"}</span>}
      <button type="button" className={control+" text-amber"} disabled={busy||!term} onClick={()=>search()}>Search</button>
    </div>
    <p className="my-2 text-xs" role="status">{busy?"Searching…":status}</p>
    {!!rows.length&&<input className={control+" w-full"} aria-label="Filter results" placeholder="Filter by hobby, topic, caption or author" value={filter} onChange={e=>setFilter(e.target.value)}/>}
    <div className="max-h-96 overflow-auto">
      {visible.map(r=><Review key={r.url} row={r} added={sources.some(s=>samePublicUrl(s.url,r.url))} add={add}/>)}
      {!!rows.length&&!visible.length&&<p>No matches on loaded pages.</p>}
    </div>
    {next&&<button type="button" className={control} disabled={busy} onClick={()=>search(next)}>Load more</button>}
  </details>
}

function Review({row:r,added,add}:{row:Candidate;added:boolean;add:(s:ReviewedExpansion)=>void}){
  const [note,edit]=useState("")
  const title=[r.label,r.date].filter(Boolean).join(" · ")
  const text=r.context?note.trim():[r.text,r.caption&&"Image description supplied with post — "+r.caption].filter(Boolean).join("\n")
  return <article className="space-y-2 break-words border-b border-line py-4">
    <a className="text-amber underline" href={r.url} target="_blank" rel="noreferrer">{title} ↗</a>
    <p>{r.text}</p>
    {r.caption&&<p className="text-xs text-fg-muted">Image description · {r.caption}</p>}
    {r.context&&!added&&<textarea aria-label="Verified context" className={control+" w-full"} value={note} placeholder="Check the original. Enter attributed context in 30+ characters. Keep third-party statements separate from the subject’s own words." onChange={e=>edit(e.target.value)}/>}
    <button type="button" className={control} disabled={added||text.length<30} onClick={()=>add({name:title,url:r.url,type:r.context?"enrichment":"website",text:[title,r.context?"Reviewer context only": "Public account",text].join("\n")})}>{added?"Already in sources":text.length<30?"Needs 30+ characters":"Confirm identity & add source"}</button>
  </article>
}