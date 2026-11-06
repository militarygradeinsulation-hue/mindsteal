import { useMemo, useState } from "react";
import { toast } from "sonner";
import type { Mindprint } from "@/lib/mindprint/types";
import type { Model } from "@/lib/mindprint/model";
import { audit, setState, uid, useStore } from "@/lib/mindprint/store";
import { buildSellToThem } from "@/lib/mindprint/sell-to-them";
import { linkedInProfileUrl, needsManualReview, prepareLinkedInReply, type LinkedInDraftStatus } from "@/lib/mindprint/linkedin-conversation";
import { btnGhost, btnPrimary, inputCls } from "@/components/mp/kit";

export function LinkedInConversationPanel({ mp, model }: { mp:Mindprint; model:Model }) {
  const state=useStore(s=>s);
  const drafts=(state.linkedinDrafts??[]).filter(d=>d.mindprintId===mp.id).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
  const [incoming,setIncoming]=useState("");
  const [context,setContext]=useState("");
  const [filter,setFilter]=useState("all");
  const strategy=useMemo(()=>buildSellToThem(mp,model,state),[mp,model,state]);
  const url=linkedInProfileUrl(mp.subject.linkedinUrl);
  const create=()=>{
    if (!incoming.trim()) { toast.error("Paste the LinkedIn message first.");return; }
    const now=new Date().toISOString();
    const item={id:uid("li"),mindprintId:mp.id,recipientName:mp.subject.name,linkedinUrl:url,incomingMessage:incoming.slice(0,5000),conversationContext:context.slice(0,10000),text:prepareLinkedInReply(mp,strategy,incoming,context),status:"draft" as const,createdAt:now,updatedAt:now};
    setState(s=>({...s,linkedinDrafts:[...(s.linkedinDrafts??[]),item].slice(-500)}));
    audit("Prepared LinkedIn reply",mp.id);setIncoming("");toast.success("Draft added to review queue.");
  };
  const edit=(id:string,text:string)=>setState(s=>({...s,linkedinDrafts:(s.linkedinDrafts??[]).map(d=>d.id===id?{...d,text,status:"draft",approvedAt:undefined,updatedAt:new Date().toISOString()}:d)}));
  const change=(id:string,status:LinkedInDraftStatus)=>{const now=new Date().toISOString();setState(s=>({...s,linkedinDrafts:(s.linkedinDrafts??[]).map(d=>d.id===id?{...d,status,updatedAt:now,...(status==="approved"?{approvedAt:now}:{}),...(status==="sent_manually"?{sentAt:now}:{})}:d)}));audit("LinkedIn draft "+status,id);};
  return <section className="mt-5 rounded border border-line p-4" aria-label="LinkedIn conversation assistant">
    <h2 className="text-lg font-semibold">LinkedIn Conversation Assistant</h2>
    <p className="mt-1 text-sm text-fg-muted">Joseph's voice + this person's Mindprint. Paste messages, review drafts, approve and copy. No automatic LinkedIn access or sending.</p>
    <p className="mt-2 text-xs text-fg-muted">{needsManualReview}</p>
    <label className="mt-4 block text-sm font-medium">Their latest LinkedIn message</label>
    <textarea className={`${inputCls} mt-1 min-h-24 w-full`} value={incoming} onChange={e=>setIncoming(e.target.value)} placeholder="Paste what they actually said" maxLength={5000}/>
    <label className="mt-3 block text-sm font-medium">Earlier conversation or your intended outcome (optional)</label>
    <textarea className={`${inputCls} mt-1 min-h-20 w-full`} value={context} onChange={e=>setContext(e.target.value)} placeholder="Paste prior messages or add context" maxLength={10000}/>
    <button type="button" className={`${btnPrimary} mt-3`} onClick={create}>Prepare reply for approval</button>
    <div className="mt-5 flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Review queue ({drafts.filter(d=>d.status==="draft").length} pending)</h3>
      <select className={inputCls} value={filter} onChange={e=>setFilter(e.target.value)} aria-label="Filter drafts"><option value="all">All</option><option value="draft">Awaiting review</option><option value="approved">Approved</option><option value="sent_manually">Sent manually</option><option value="archived">Archived</option></select>
    </div>
    <div className="mt-3 space-y-3">{drafts.filter(d=>filter==="all"||d.status===filter).map(d=><article key={d.id} className="rounded border border-line p-3">
      <p className="text-xs text-fg-muted">{d.recipientName} · {new Date(d.createdAt).toLocaleString()} · {d.status.replace("_"," ")}</p>
      <details className="mt-2"><summary className="cursor-pointer text-xs">Original message and context</summary><p className="mt-2 whitespace-pre-wrap text-xs">{d.incomingMessage}</p>{d.conversationContext&&<p className="mt-2 whitespace-pre-wrap text-xs text-fg-muted">{d.conversationContext}</p>}</details>
      <label className="mt-3 block text-xs">Your response (editable)</label>
      <textarea className={`${inputCls} mt-1 min-h-36 w-full`} value={d.text} onChange={e=>edit(d.id,e.target.value)} maxLength={5000}/>
      <div className="mt-2 flex flex-wrap gap-2">
        {d.status==="draft"&&<button type="button" className={btnPrimary} onClick={()=>change(d.id,"approved")}>Approve</button>}
        {d.status==="approved"&&<><button type="button" className={btnGhost} onClick={async()=>{try{await navigator.clipboard.writeText(d.text);toast.success("Copied. Paste into LinkedIn to send.");}catch{toast.error("Copy failed.");}}}>Copy approved reply</button>
          {d.linkedinUrl&&<a className={btnGhost} href={d.linkedinUrl} target="_blank" rel="noopener noreferrer">Open LinkedIn profile</a>}
          <button type="button" className={btnGhost} onClick={()=>change(d.id,"sent_manually")}>Mark sent manually</button></>}
        {d.status!=="archived"&&<button type="button" className={btnGhost} onClick={()=>change(d.id,"archived")}>Archive</button>}
      </div>
    </article>)}{!drafts.length&&<p className="text-sm text-fg-muted">No drafts yet. Paste a conversation to begin.</p>}</div>
  </section>;
}
