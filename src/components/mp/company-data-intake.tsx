import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { Upload, FileText, Link2, Users, Trash2 } from "lucide-react";
import { btnGhost, btnPrimary, inputCls, Panel } from "@/components/mp/kit";
import { audit, uid } from "@/lib/mindprint/store";
import { parseGoldenReportFile, goldenMatches } from "@/lib/mindprint/golden-report";
import type { CompanyWorkspace, CompanyMember, Mindprint } from "@/lib/mindprint/types";
import type { CompanySummary } from "@/lib/mindprint/company-intelligence";

type Props = {
  company: CompanyWorkspace;
  scans: Mindprint[];
  summary: CompanySummary | null;
  update: (fn: (w: CompanyWorkspace) => CompanyWorkspace) => void;
  openTeam: () => void;
};
const now=()=>new Date().toISOString();
const isLinkedIn=(url:string)=>{
  try {
    const parsed=new URL(url.trim());
    if (parsed.protocol!=="https:") return null;
    if(!["linkedin.com","www.linkedin.com","m.linkedin.com"].includes(parsed.hostname.toLowerCase()))return null;
    if(!/^\/in\/[^/?#]+\/?$/.test(parsed.pathname))return null;
    return "https://www.linkedin.com"+parsed.pathname.replace(/\/$/,"");
  }catch{return null;}
};
export function CompanyDataIntake({company,scans,summary,update,openTeam}:Props){
  const [filter,setFilter]=useState("");
  const [selected,setSelected]=useState<string[]>([]);
  useEffect(()=>{setSelected([]);setPermission(false);setFilter("");},[company.id]);
  const [permission,setPermission]=useState(false);
  const [makeLeader,setMakeLeader]=useState(true);
  const [urls,setUrls]=useState("");
  const [goldBusy,setGoldBusy]=useState(false);
  const [goldFile,setGoldFile]=useState<File|null>(null);
  const [reportError,setReportError]=useState("");
  const eligible=useMemo(()=>scans.filter(mp=>!mp.demo&&!company.members.some(m=>m.mindprintId===mp.id)
    &&(mp.subject.name+" "+mp.subject.company+" "+mp.subject.role).toLowerCase().includes(filter.toLowerCase())),[scans,company.members,filter]);
  const addScans=()=>{
    if(!selected.length)return toast.error("Select at least one saved scan.");
    const additions=scans.filter(mp=>selected.includes(mp.id) && !company.members.some(m=>m.mindprintId===mp.id));
    if(!additions.length)return toast.warning("These scans are already in this company.");
    if(!permission)return toast.error("Confirm that permission has been obtained before including profile data.");
    const members:CompanyMember[]=additions.map(mp=>({
      id:uid("member"),name:mp.subject.name,title:mp.subject.role||"",department:"",
      responsibility:"",mindprintId:mp.id,linkedinUrl:mp.subject.linkedinUrl,
      consent:"authorized",createdAt:now(),updatedAt:now()
    }));
    update(w=>({...w,members:[...(w.members??[]),...members],
      leaderMemberId:w.leaderMemberId|| (makeLeader ? members[0]?.id : undefined)}));
    audit("Added "+members.length+" saved scans to Company Mindprint",company.name);
    toast.success(members.length+" Mindprint scan(s) added to the company dataset.");
    setSelected([]);setPermission(false);openTeam();
  };
  const addLinkedIn=()=>{
    const pieces=urls.split(/[\s,;]+/).map(s=>s.trim()).filter(Boolean);
    if(!pieces.length)return toast.error("Paste one or more LinkedIn profile URLs.");
    const links=[...new Set(pieces.map(isLinkedIn).filter((s):s is string=>!!s))];
    if(links.length!==pieces.length)toast.warning("Invalid or duplicate LinkedIn URLs were skipped.");
    const existing=new Set((company.members??[]).map(m=>
      m.linkedinUrl?isLinkedIn(m.linkedinUrl):null).filter(Boolean));
    const fresh=links.filter(link=>!existing.has(link)&&!scans.some(mp=>
      company.members.some(m=>m.mindprintId===mp.id)&&isLinkedIn(mp.subject.linkedinUrl??"")===link));
    if(!fresh.length)return toast.error("No new valid LinkedIn profiles found.");
    const members:CompanyMember[]=fresh.map(link=>{
      // Malformed percent escapes are legal in some URLs but must not crash the roster.
      const segment=new URL(link).pathname.split("/")[2]||"profile";
      let slug=segment;
      try { slug=decodeURIComponent(segment); } catch { /* keep the safe original URL segment */ }
      return {id:uid("member"),name:"Pending: "+slug.replace(/[-_]+/g," ").slice(0,80),
        title:"",department:"",responsibility:"",linkedinUrl:link,
        consent:"pending",createdAt:now(),updatedAt:now()};
    });
    update(w=>({...w,members:[...(w.members??[]),...members]}));
    audit("Queued "+members.length+" LinkedIn links for company scanning",company.name);
    toast.success(members.length+" profile link(s) saved. Open each scan to retrieve or paste real source content.");
    setUrls("");openTeam();
  };
  const uploadReport=async()=>{
    if(!goldFile)return toast.error("Select a Golden Report file.");
    setGoldBusy(true);setReportError("");
    try{
      const parsed=await parseGoldenReportFile(goldFile);
      if(parsed.companyName && parsed.companyName.trim().toLowerCase()!==company.name.trim().toLowerCase()
        && !window.confirm("The file names '"+parsed.companyName+"' but this workspace is '"+company.name+"'. Import here anyway?"))return;
      const report={...parsed,id:uid("gold")};
      update(w=>({...w,goldenReports:[...(w.goldenReports??[]),report].slice(-10)}));
      audit("Imported Golden Report",report.fileName);
      toast.success("Golden Report saved. "+report.findings.length+" findings and "+report.leaks.length+" leaks added.");
      setGoldFile(null);
    }catch(error){const msg=error instanceof Error?error.message:"Golden Report could not be read.";setReportError(msg);toast.error(msg);}
    finally{setGoldBusy(false);}
  };
  const golden=company.goldenReports??[];
  const latest=golden[golden.length-1];
  const matches=latest?goldenMatches(latest,summary?.signals??[]):[];
  return <div className="space-y-4">
    <div className="grid gap-4 xl:grid-cols-2">
      <Panel title="Choose from your saved Mindprints" eyebrow="Dataset 01 · Existing scans">
        <p className="mb-3 text-xs text-fg-muted">Select multiple people already in your Mindprint library. Nothing is re-scanned or charged again.</p>
        <input className={inputCls+" mb-3"} placeholder="Search existing scans by person, company or role" value={filter} onChange={e=>setFilter(e.target.value)} aria-label="Search saved Mindprints"/>
        <div className="max-h-56 space-y-1 overflow-y-auto border border-line rounded-md p-2">
          {eligible.map(mp=><label key={mp.id} className="flex cursor-pointer items-center gap-3 rounded p-2 text-sm hover:bg-panel-2">
            <input type="checkbox" aria-label={"Select "+mp.subject.name} checked={selected.includes(mp.id)}
              onChange={e=>setSelected(xs=>e.target.checked?[...xs,mp.id]:xs.filter(x=>x!==mp.id))}/>
            <span className="min-w-0 flex-1"><strong>{mp.subject.name}</strong><span className="block truncate text-xs text-fg-dim">{mp.subject.role} · {mp.subject.company}</span></span>
            <span className="text-[11px] text-fg-muted">{mp.evidence.length} records</span>
          </label>)}
          {!eligible.length&&<p className="p-2 text-xs text-fg-muted">No available scans match. All linked scans remain available in the company roster.</p>}
        </div>
        <label className="mt-3 flex gap-2 text-xs"><input type="checkbox" checked={permission} onChange={e=>setPermission(e.target.checked)}/>I have permission to include the selected scans in this company analysis.</label>
        {!company.leaderMemberId&&<label className="mt-2 flex gap-2 text-xs"><input type="checkbox" checked={makeLeader} onChange={e=>setMakeLeader(e.target.checked)}/>Make the first selected person the company leader (editable later).</label>}
        <button className={btnPrimary+" mt-3"} onClick={addScans} disabled={!selected.length||!permission}><Users className="h-4 w-4"/>Add {selected.length||""} selected scan(s)</button>
      </Panel>
      <Panel title="Add people from LinkedIn links" eyebrow="Dataset 02 · New profile sources">
        <p className="mb-3 text-xs text-fg-muted">Paste one or many LinkedIn profile URLs, one per line. We save the links as pending people and let you run the existing Mindprint scan for each. A URL alone never creates invented cognitive findings.</p>
        <textarea className={inputCls+" min-h-[135px]"} value={urls} onChange={e=>setUrls(e.target.value)}
          placeholder={"https://www.linkedin.com/in/example-person\nhttps://www.linkedin.com/in/another-person"} aria-label="LinkedIn profile URLs"/>
        <button className={btnPrimary+" mt-3"} onClick={addLinkedIn}><Link2 className="h-4 w-4"/>Add LinkedIn profiles</button>
        {company.members.some(m=>m.linkedinUrl&&!m.mindprintId)&&<div className="mt-4 space-y-2">
          <p className="text-xs font-medium">Ready to scan</p>
          {company.members.filter(m=>m.linkedinUrl&&!m.mindprintId).map(m=><div key={m.id} className="flex flex-wrap items-center justify-between gap-2 border border-line rounded p-2 text-xs">
            <span className="break-all">{m.linkedinUrl}</span>
            <Link className={btnGhost} to="/scan" search={{sample:undefined,companyId:company.id,memberId:m.id,linkedin:m.linkedinUrl,companyName:company.name,personName:undefined}}>Scan profile</Link>
          </div>)}
        </div>}
      </Panel>
    </div>
    <Panel title="Upload the company's Golden Report" eyebrow="Dataset 03 · Financial and operational findings">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div>
          <p className="text-xs text-fg-muted">Upload a Golden Report JSON, text-selectable PDF, TXT or Markdown report. JSON preserves structured leaks, evidence and financial fields best. PDF reading is limited to selectable text and cannot OCR scanned images.</p>
          <label className="mt-3 block text-sm">Golden Report file<input className={inputCls+" mt-2 block w-full"} type="file" accept=".json,.pdf,.txt,.md,application/json,application/pdf" onChange={e=>setGoldFile(e.target.files?.[0]??null)}/></label>
          <button className={btnPrimary+" mt-3"} disabled={!goldFile||goldBusy} onClick={()=>void uploadReport()}><Upload className="h-4 w-4"/>{goldBusy?"Reading report...":"Import Golden Report"}</button>
          {reportError&&<p className="mt-2 text-xs text-danger" role="alert">{reportError}</p>}
          <p className="mt-3 text-xs text-fg-dim">Only extracted, bounded report data is retained in your existing private vault. The original file isn't copied into your Mindprint library.</p>
        </div>
        <div className="space-y-2">
          {!latest&&<div className="rounded border border-line p-4 text-xs text-fg-muted">No Golden Report uploaded yet. Add one to connect company processes and financial leaks with Mindprint evidence.</div>}
          {latest&&<div className="rounded border border-line p-3">
            <div className="flex items-center gap-2 text-sm"><FileText className="h-4 w-4"/><strong>Latest: {latest.title}</strong></div>
            <div className="mt-2 text-xs text-fg-muted">{latest.findings.length} findings · {latest.leaks.length} leaks · {latest.sourceType.toUpperCase()} · {new Date(latest.importedAt).toLocaleDateString()}</div>
            {typeof latest.exposureHigh==="number"&&<p className="mt-2 text-sm">Reported maximum annual exposure: <strong>{latest.exposureHigh.toLocaleString("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0})}</strong></p>}
            <p className="mt-2 text-xs text-fg-dim">{latest.extractionNote}</p>
          </div>}
          <div className="space-y-1">{golden.map((r,i)=><div key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-1 text-xs">
            <span>v{i+1}: {r.fileName}</span>
            <button className={btnGhost} aria-label={"Remove "+r.fileName} onClick={()=>{
              if(!confirm("Remove this Golden Report dataset version?"))return;
              update(w=>({...w,goldenReports:(w.goldenReports??[]).filter(x=>x.id!==r.id)}));
              audit("Removed Golden Report dataset",r.fileName);
            }}><Trash2 className="h-3 w-3"/></button>
          </div>)}</div>
        </div>
      </div>
      {latest&&<div className="mt-5 border-t border-line pt-4">
        <div className="mb-2 flex items-center justify-between"><h3 className="text-sm font-medium">Golden Report ↔ Mindprint data connections</h3><span className="text-xs text-fg-dim">{matches.length} topic overlaps · hypotheses only</span></div>
        {matches.length?<div className="grid gap-2 md:grid-cols-2">{matches.slice(0,8).map((m,i)=><div key={i} className="rounded border border-line p-3 text-xs">
          <p className="font-medium">{m.finding.title}</p>
          <p className="mt-1 text-fg-muted">Related Mindprint signal: {m.signal.label} ({m.signal.people.join(", ")})</p>
          <p className="mt-1 text-fg-dim">Shared theme: {m.topic}. This is not proof the person caused the finding.</p>
        </div>)}</div>:<p className="text-xs text-fg-muted">No documented topic overlap yet. Add authorized Mindprint scans and structured Golden Report findings to build links.</p>}
      </div>}
    </Panel>
  </div>;
}
