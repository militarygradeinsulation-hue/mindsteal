import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Download, Trash2, RotateCcw, Cloud, CloudOff } from "lucide-react";
import { PageHeader, Panel, btnGhost, btnPrimary, inputCls } from "@/components/mp/kit";
import { audit, getState, resetStore, setState, uid, useStore, useCloudSyncStatus, retryCloudSave, cloudFailureLabel } from "@/lib/mindprint/store";
import { GOALS, type Goal, type Settings } from "@/lib/mindprint/types";
import { cn } from "@/lib/utils";
import { AssistantConnection } from "@/components/mp/assistant-connection";
import { LinkedInProfileSync } from "@/components/mp/linkedin-actions";

export const Route = createFileRoute("/_app/settings")({
  head: () => ({
    meta: [
      { title: "Settings — MINDPRINT" },
      { name: "description", content: "Workspace, roles, lenses, playbooks, data export/deletion and audit log." },
      { property: "og:title", content: "MINDPRINT Settings" },
      { property: "og:description", content: "Configure your workspace and data controls." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettingsPage,
});

const SIGNALS = ["proof.roi", "proof.case", "proof.demo", "proof.pilot", "proof.peer", "risk.cautious", "risk.experimental", "decision.implementation", "decision.consensus", "think.strategic", "think.operational", "think.systems", "lead.autonomy", "lead.accountability", "lead.culture", "trust.evidence", "trust.social"];

function SettingsPage() {
  const s = useStore((x) => x.settings);
  const cloud=useCloudSyncStatus();
  const cloudLabel=cloud.phase==="saved"?"Cloud confirmed":cloud.phase==="saving"?"Saving changes":cloud.phase==="pending"?"Local changes pending":cloud.phase==="connecting"?"Checking cloud connection":cloudFailureLabel(cloud.reason);
  const lenses = useStore((x) => x.lenses); const playbooks = useStore((x) => x.playbooks); const folders = useStore((x) => x.folders); const auditLog = useStore((x) => x.audit);
  const setS = (p: Partial<Settings>) => setState((st) => ({ ...st, settings: { ...st.settings, ...p } }));
  const [lensName, setLensName] = useState(""); const [weights, setWeights] = useState<Record<string, number>>({});
  const [pb, setPb] = useState({ name: "", goal: "Sell" as Goal, body: "" }); const [folder, setFolder] = useState("");

  const exportAll = (recordAudit=true) => {
    const blob = new Blob([JSON.stringify(getState(), null, 2)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `mindprint-export-${new Date().toISOString().slice(0, 10)}.json`; a.click();
    if(recordAudit)audit("Exported workspace data");
  };

  return (
    <div>
      <PageHeader eyebrow="Settings" title="Workspace & controls" />
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Cloud sync" className="xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-start gap-2">
              {cloud.phase==="error"?<CloudOff className="mt-0.5 h-5 w-5 shrink-0 text-danger"/>:<Cloud className="mt-0.5 h-5 w-5 shrink-0 text-amber"/>}
              <div aria-live="polite"><div className="text-sm font-semibold">{cloudLabel}</div>
                <p className="mt-1 text-xs text-fg-muted">{cloud.lastConfirmedAt?"Last cloud confirmation: "+new Date(cloud.lastConfirmedAt).toLocaleString():"No save confirmation for this session yet."}</p>
                {cloud.phase==="error"&&<p className="mt-1 text-xs text-fg-muted">Your local copy is retained. Export a backup before closing or switching devices.</p>}
              </div>
            </div>
            <div className="flex flex-wrap gap-2"><button className={btnPrimary} disabled={cloud.phase==="saving"||cloud.phase==="connecting"} onClick={retryCloudSave}>Retry cloud sync</button><button className={btnGhost} onClick={()=>exportAll(false)}><Download className="h-4 w-4"/>Export local backup</button></div>
          </div>
        </Panel>
        <Panel title="Profile & two-sided context">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs text-fg-dim">Your name<input className={cn(inputCls, "mt-1")} value={s.userName} onChange={(e) => setS({ userName: e.target.value })} /></label>
            <label className="text-xs text-fg-dim">Workspace<input className={cn(inputCls, "mt-1")} value={s.workspace} onChange={(e) => setS({ workspace: e.target.value })} /></label>
          </div>
          <label className="mt-3 block text-xs text-fg-dim">About me / my company (used for Why Me)<textarea className={cn(inputCls, "mt-1 min-h-24")} value={s.aboutMe} onChange={(e) => setS({ aboutMe: e.target.value })} /></label>
        </Panel>
        <LinkedInProfileSync />
        <AssistantConnection />
        <Panel title="Team & roles" eyebrow="Role-based access (placeholder)">
          <div className="space-y-2 text-sm">
            {[["Joseph", "Owner"], ["Avery", "Analyst"], ["Sam", "Viewer"]].map(([n, r]) => <div key={n} className="flex justify-between border-b border-line py-1.5"><span>{n}</span><span className="font-mono text-xs text-fg-dim">{r}</span></div>)}
          </div>
          <label className="mt-3 block text-xs text-fg-dim">Your role<select className={cn(inputCls, "mt-1")} value={s.role} onChange={(e) => setS({ role: e.target.value as Settings["role"] })}>{["Owner", "Admin", "Analyst", "Viewer"].map((r) => <option key={r}>{r}</option>)}</select></label>
          <p className="mt-2 text-xs text-fg-dim">Owners/Admins manage integrations and deletion. Analysts create Mindprints. Viewers read briefs. Enforcement activates with a workspace backend.</p>
        </Panel>

        <Panel title="Custom analysis lens builder">
          <input className={inputCls} placeholder="Lens name" value={lensName} onChange={(e) => setLensName(e.target.value)} />
          <div className="mt-3 grid grid-cols-2 gap-2">{SIGNALS.map((k) => <label key={k} className="flex items-center justify-between gap-2 rounded-sm border border-line px-2 py-1 font-mono text-[11px]">{k}<input type="number" min={0} max={3} step={0.1} className="w-14 rounded-sm bg-panel-2 px-1 text-right" value={weights[k] ?? ""} onChange={(e) => setWeights((w) => ({ ...w, [k]: Number(e.target.value) }))} /></label>)}</div>
          <button className={cn(btnPrimary, "mt-3")} onClick={() => { const w = Object.fromEntries(Object.entries(weights).filter(([, v]) => v > 0)); if (!lensName || !Object.keys(w).length) { toast.error("Name the lens and set at least one weight."); return; } setState((st) => ({ ...st, lenses: [...st.lenses, { id: uid("lens"), name: lensName, description: "Custom lens", weights: w }] })); setLensName(""); setWeights({}); toast.success("Lens saved. View it on any Mindprint → Lenses."); }}>Save lens</button>
          <div className="mt-3 flex flex-wrap gap-1.5">{lenses.map((l) => <span key={l.id} className="rounded-sm border border-line px-2 py-0.5 text-xs">{l.name}<button className="ml-1 text-fg-dim hover:text-danger" onClick={() => setState((st) => ({ ...st, lenses: st.lenses.filter((x) => x.id !== l.id) }))} aria-label={`Delete ${l.name}`}>×</button></span>)}</div>
        </Panel>

        <Panel title="Saved playbook templates">
          <div className="grid gap-2 sm:grid-cols-2"><input className={inputCls} placeholder="Template name" value={pb.name} onChange={(e) => setPb({ ...pb, name: e.target.value })} /><select className={inputCls} value={pb.goal} onChange={(e) => setPb({ ...pb, goal: e.target.value as Goal })}>{GOALS.map((g) => <option key={g}>{g}</option>)}</select></div>
          <textarea className={cn(inputCls, "mt-2 min-h-20")} placeholder="Template body" value={pb.body} onChange={(e) => setPb({ ...pb, body: e.target.value })} />
          <button className={cn(btnGhost, "mt-2")} onClick={() => { if (!pb.name || !pb.body) return; setState((st) => ({ ...st, playbooks: [...st.playbooks, { id: uid("pb"), ...pb }] })); setPb({ name: "", goal: "Sell", body: "" }); toast.success("Template saved to Message Lab."); }}>Save template</button>
          <div className="mt-3 space-y-1">{playbooks.map((p) => <div key={p.id} className="flex justify-between text-sm"><span>{p.name} <span className="text-fg-dim">· {p.goal}</span></span><button className="text-xs text-fg-dim hover:text-danger" onClick={() => setState((st) => ({ ...st, playbooks: st.playbooks.filter((x) => x.id !== p.id) }))}>Delete</button></div>)}</div>
        </Panel>

        <Panel title="Folders">
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (folder.trim()) setState((st) => ({ ...st, folders: Array.from(new Set([...st.folders, folder.trim()])) })); setFolder(""); }}><input className={inputCls} value={folder} onChange={(e) => setFolder(e.target.value)} placeholder="New folder" /><button className={btnGhost}>Add</button></form>
          <div className="mt-3 flex flex-wrap gap-1.5">{folders.map((f) => <span key={f} className="rounded-sm bg-panel-3 px-2 py-0.5 text-xs">{f}</span>)}</div>
          <div className="mt-6 eyebrow mb-2">Change alerts (placeholder)</div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-[var(--amber)]" defaultChecked /> Alert on role or headline change</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-[var(--amber)]" /> Alert on new recurring topic</label>
          <p className="mt-1 text-xs text-fg-dim">Requires an authorized source connector for monitoring.</p>
        </Panel>

        <Panel title="Data export & deletion">
          <div className="flex flex-wrap gap-2">
            <button className={btnGhost} onClick={()=>exportAll()}><Download className="h-4 w-4" />Export all data (JSON)</button>
            <button className={cn(btnGhost, "text-danger")} onClick={() => { if (!confirm("Delete ALL Mindprints, sources, notes and reports?")) return; setState((st) => ({ ...st, mindprints: [], notes: [], comments: [], reports: [], shares: [], reminders: [] })); audit("Deleted all Mindprint data"); toast.success("All Mindprint and source data deleted."); }}><Trash2 className="h-4 w-4" />Delete all data</button>
            <button className={btnGhost} onClick={() => { resetStore(); toast.success("Demo data restored."); }}><RotateCcw className="h-4 w-4" />Restore demo data</button>
          </div>
          <p className="mt-3 text-xs text-fg-dim">Individual Mindprints can be deleted from their profile or the library. Deletion removes underlying source text and evidence. See <Link to="/methodology" className="text-amber underline">guardrails</Link>.</p>
          <div className="mt-4 eyebrow mb-1">Browser extension</div><Link to="/extension" className="text-sm text-amber underline">Extension & import endpoint spec</Link>
        </Panel>

        <Panel title="Audit log" className="xl:col-span-2">
          <div className="max-h-80 overflow-y-auto">
            <table className="w-full text-sm"><tbody>{auditLog.map((a) => <tr key={a.id} className="border-b border-line"><td className="py-1.5 font-mono text-xs text-fg-dim">{a.at.slice(0, 19).replace("T", " ")}</td><td className="py-1.5">{a.actor}</td><td className="py-1.5">{a.action}</td><td className="py-1.5 text-fg-muted">{a.target}</td></tr>)}</tbody></table>
          </div>
        </Panel>
      </div>
    </div>
  );
}
