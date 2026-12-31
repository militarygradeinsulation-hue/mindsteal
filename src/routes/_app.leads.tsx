import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ExternalLink, RefreshCw, Trash2, Flame, Mail } from "lucide-react";
import { toast } from "sonner";
import {signalConsentFromNotes} from "@/lib/mindprint/signal-capture";
import { deletePublicLead, listPublicLeads, siteInterest, updatePublicLeadStatus, type PublicLeadRow, type SiteInterest, type InterestVisitor } from "@/lib/mindprint/public-leads.functions";

export const Route = createFileRoute("/_app/leads")({
  head: () => ({ meta: [
    { title: "Leads & Interest | Mindprint by Aetheris" },
    { name: "robots", content: "noindex, nofollow, noarchive" },
  ] }),
  component: Leads,
});

const ago = (iso: string) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  return m < 60 ? m + "m ago" : m < 1440 ? Math.round(m / 60) + "h ago" : Math.round(m / 1440) + "d ago";
};
const heat = (score: number) => score >= 20 ? "Hot" : score >= 8 ? "Warm" : "Browsing";

function Leads() {
  const [leads, setLeads] = useState<PublicLeadRow[]>([]);
  const [interest, setInterest] = useState<SiteInterest | null>(null);
  const [days, setDays] = useState(30);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const load = async (d = days) => {
    setLoading(true); setError("");
    try {
      const [l, i] = await Promise.all([listPublicLeads(), siteInterest({ data: { days: d } }).catch(() => null)]);
      setLeads(l); setInterest(i);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load leads."); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  const setStatus = async (id: string, status: PublicLeadRow["status"]) => {
    await updatePublicLeadStatus({ data: { id, status } });
    setLeads(rows => rows.map(row => row.id === id ? { ...row, status, updated_at: new Date().toISOString() } : row));
  };
  const remove = async (lead: PublicLeadRow) => {
    if (!window.confirm("Delete the lead " + lead.full_name + "? This cannot be undone.")) return;
    try { await deletePublicLead({ data: { id: lead.id } }); setLeads(rows => rows.filter(r => r.id !== lead.id)); toast.success("Lead deleted."); }
    catch { toast.error("Could not delete the lead."); }
  };
  const trailByLead = useMemo(() => new Map((interest?.visitors ?? []).filter(v => v.leadId).map(v => [v.leadId!, v])), [interest]);
  const t = interest?.totals;
  const maxDay = Math.max(1, ...(interest?.byDay ?? []).map(d => d.visitors));

  return <div className="space-y-8">
    <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-5">
      <div><p className="font-mono text-xs uppercase tracking-[.16em] text-amber">PUBLIC INTAKE</p><h1 className="mt-2 font-display text-3xl">Leads &amp; Interest</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-fg-muted">Who visits the public site, what they read and click, and who asked to be contacted. Visitors are anonymous until they submit the form; then their earlier visits attach to the lead.</p></div>
      <div className="flex items-center gap-2">
        <select aria-label="Period" value={days} onChange={e => { const d = +e.target.value; setDays(d); void load(d); }} className="border border-line bg-black px-3 py-2 text-xs">
          <option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option>
        </select>
        <button type="button" onClick={() => void load()} className="ms-action px-4 py-2" disabled={loading}><RefreshCw className={"h-4 w-4 " + (loading ? "animate-spin" : "")} />Refresh</button>
      </div>
    </div>
    {error && <div className="border border-red-500/60 bg-red-950/20 p-4 text-sm text-red-200">{error}</div>}

    <section aria-labelledby="interest-h" className="space-y-4">
      <h2 id="interest-h" className="font-mono text-xs uppercase tracking-[.16em] text-amber">Site interest</h2>
      {interest && !interest.available && <div className="border border-line p-5 text-sm text-fg-muted">Visit tracking is not switched on yet. It starts once the site-events table is installed.</div>}
      {t && interest?.available && <>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {([["Visitors", t.visitors], ["Returning", t.returning], ["Page views", t.views], ["Clicks", t.clicks], ["Engaged", t.engaged], ["Qualified 3/3", t.qualifiedYes], ["Leads", t.leads]] as const).map(([k, v]) =>
            <div key={k} className="border border-line bg-panel p-3"><div className="font-mono text-[10px] uppercase text-fg-dim">{k}</div><div className="mt-1 text-2xl font-semibold">{v}</div></div>)}
        </div>
        {interest.byDay.length > 0 && <div className="border border-line bg-panel p-4">
          <div className="font-mono text-[10px] uppercase text-fg-dim">Visitors per day</div>
          <div className="mt-3 flex h-24 items-end gap-1" role="img" aria-label="Visitors per day chart">
            {interest.byDay.map(d => <div key={d.day} title={d.day + ": " + d.visitors + " visitors, " + d.views + " views"} className="flex-1 bg-amber/70" style={{ height: Math.max(4, d.visitors / maxDay * 100) + "%" }} />)}
          </div>
        </div>}
        <div className="grid gap-3 lg:grid-cols-3">
          <List title="Top pages" rows={interest.pages.map(p => [p.path, p.views])} />
          <List title="Top clicks" rows={interest.clicks.map(c => [c.label, c.count])} />
          <List title="Where visitors came from" rows={[...interest.sources.map(s => [s.source, s.visitors] as [string, number]), ...interest.countries.map(c => ["Country " + c.country, c.visitors] as [string, number])]} />
        </div>
        <div className="border border-line bg-panel">
          <div className="border-b border-line p-4 font-mono text-[10px] uppercase text-fg-dim">Visitors, most interested first</div>
          {!interest.visitors.length && <p className="p-4 text-sm text-fg-muted">No visits in this period.</p>}
          {interest.visitors.map(v => <VisitorRow key={v.visitor} v={v} lead={leads.find(l => l.id === v.leadId)} open={open === v.visitor} toggle={() => setOpen(o => o === v.visitor ? null : v.visitor)} />)}
        </div>
      </>}
    </section>

    <section aria-labelledby="leads-h" className="space-y-4">
      <h2 id="leads-h" className="font-mono text-xs uppercase tracking-[.16em] text-amber">Contact requests</h2>
      {!loading && !leads.length && <div className="border border-line p-6 text-sm text-fg-muted">No leads yet.</div>}
      <div className="grid gap-4">
        {leads.map(lead => { const trail = trailByLead.get(lead.id); const marketing=signalConsentFromNotes(lead.notes); return <article key={lead.id} className="border border-line bg-panel p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div><h3 className="text-xl font-semibold">{lead.full_name}</h3><p className="mt-1 text-sm text-fg-muted">{lead.company || "Company not provided"} · {marketing===false?<span title="No marketing follow-up permission">{lead.email}</span>:<a className="underline" href={"mailto:" + lead.email}>{lead.email}</a>}{lead.phone ? " · " + lead.phone : ""}</p>
              <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-fg-dim">{new Date(lead.created_at).toLocaleString()} · scan {lead.scan_status} · {lead.source_count ?? 0} sources</p></div>
            <div className="flex items-center gap-2">
              {marketing===false?<span className="text-xs text-fg-muted">No follow-up opt-in</span>:<a href={"mailto:" + lead.email} className="ms-action px-3 py-2"><Mail className="h-4 w-4" />Email</a>}
              <select aria-label={"Status for " + lead.full_name} value={lead.status} onChange={e => void setStatus(lead.id, e.target.value as PublicLeadRow["status"])} className="border border-line bg-black px-3 py-2 text-xs uppercase">
                <option value="new">New</option><option value="reviewing">Reviewing</option><option value="contacted">Contacted</option><option value="closed">Closed</option>
              </select>
              <button type="button" onClick={() => void remove(lead)} aria-label={"Delete lead " + lead.full_name} className="ms-action px-3 py-2 text-red-300"><Trash2 className="h-4 w-4" /></button>
            </div>
          </div>
          {lead.notes && <p className="mt-3 text-sm text-fg-muted">{lead.notes}</p>}
          {lead.linkedin_url && <a href={lead.linkedin_url} target="_blank" rel="noreferrer noopener" className="mt-4 inline-flex items-center gap-2 text-sm text-amber underline underline-offset-4">Open LinkedIn <ExternalLink className="h-4 w-4" /></a>}
          {trail && <div className="mt-4 border-t border-line pt-4"><div className="font-mono text-[10px] uppercase text-fg-dim">What they looked at before contacting you</div><Trail v={trail} /></div>}
          {lead.scan_preview?.nextStep && <p className="mt-4 border-l-2 border-amber pl-3 text-sm leading-6 text-fg-muted">{lead.scan_preview.nextStep}</p>}
        </article>; })}
      </div>
    </section>
  </div>;
}

function List({ title, rows }: { title: string; rows: [string, number][] }) {
  return <div className="border border-line bg-panel p-4"><div className="font-mono text-[10px] uppercase text-fg-dim">{title}</div>
    {!rows.length ? <p className="mt-2 text-sm text-fg-muted">None yet.</p> : <ul className="mt-2 space-y-1 text-sm">{rows.map(([k, v]) => <li key={k} className="flex justify-between gap-3"><span className="truncate">{k || "(none)"}</span><span className="font-mono text-fg-dim">{v}</span></li>)}</ul>}
  </div>;
}

function VisitorRow({ v, lead, open, toggle }: { v: InterestVisitor; lead?: PublicLeadRow; open: boolean; toggle: () => void }) {
  const h = heat(v.score);
  return <div className="border-b border-line last:border-b-0">
    <button type="button" onClick={toggle} aria-expanded={open} className="flex w-full flex-wrap items-center gap-3 p-4 text-left hover:bg-panel-3">
      <span className={"inline-flex items-center gap-1 rounded-sm px-2 py-0.5 font-mono text-[10px] uppercase " + (h === "Hot" ? "bg-red-900/60 text-red-200" : h === "Warm" ? "bg-amber/20 text-amber" : "bg-panel-3 text-fg-dim")}>{h === "Hot" && <Flame className="h-3 w-3" />}{h}</span>
      <span className="font-semibold">{lead ? lead.full_name + " · " + (lead.company || lead.email) : "Anonymous visitor"}</span>
      <span className="text-xs text-fg-dim">{v.views} views · {v.clicks} clicks · {v.sessions} visit{v.sessions === 1 ? "" : "s"}{v.qualifiedYes ? " · answered yes " + v.qualifiedYes + "/3" : ""}</span>
      <span className="ml-auto text-xs text-fg-dim">{[v.source, v.country, v.device].filter(Boolean).join(" · ")} · last {ago(v.lastSeen)}</span>
    </button>
    {open && <div className="px-4 pb-4"><Trail v={v} />
      {!lead && <p className="mt-2 text-xs text-fg-dim">Anonymous until they submit the contact form. No name, email or IP address is stored for visits.</p>}</div>}
  </div>;
}

function Trail({ v }: { v: InterestVisitor }) {
  return <ol className="mt-2 space-y-1 text-sm">{v.trail.map((s, i) => <li key={i} className="flex gap-3"><span className="w-24 shrink-0 font-mono text-[11px] text-fg-dim">{new Date(s.at).toLocaleDateString(undefined, { month: "short", day: "numeric" })} {new Date(s.at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}</span><span className="text-fg-dim">{s.event}</span><span className="truncate">{s.what}</span></li>)}</ol>;
}
