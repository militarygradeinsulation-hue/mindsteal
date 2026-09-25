import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader, Panel, btnGhost, btnPrimary, useAllModels } from "@/components/mp/kit";
import { audit, setState, useStore } from "@/lib/mindprint/store";
import type { Integration } from "@/lib/mindprint/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/integrations")({
  head: () => ({
    meta: [
      { title: "Integrations — MINDPRINT" },
      { name: "description", content: "Connect CRM, enrichment, calendar, Slack, transcripts and document sources." },
      { property: "og:title", content: "MINDPRINT Integrations" },
      { property: "og:description", content: "HubSpot, Salesforce, Pipedrive, Apollo, Clay, Gmail, Calendar, Slack, Gong and more." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Integrations,
});

function Integrations() {
  const list = useStore((s) => s.integrations);
  const all = useAllModels();
  const [open, setOpen] = useState<Integration | null>(null);
  const cats = Array.from(new Set(list.map((i) => i.category)));
  const set = (id: string, status: Integration["status"]) => {
    setState((s) => ({ ...s, integrations: s.integrations.map((i) => i.id === id ? { ...i, status, lastSync: status === "demo_connected" ? new Date().toISOString() : undefined } : i) }));
    audit(status === "demo_connected" ? "Connected integration (demo)" : "Disconnected integration", id);
  };
  return (
    <div>
      <PageHeader eyebrow="Workflow" title="Integrations" description="Live connections require authorization by a workspace admin. Demo mode simulates connected states so every workflow can be tested." />
      <div className="space-y-8">
        {cats.map((c) => (
          <div key={c}>
            <div className="eyebrow mb-3">{c}</div>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {list.filter((i) => i.category === c).map((i) => (
                <div key={i.id} className="rounded-md border border-line bg-panel/80 p-4">
                  <div className="flex items-center justify-between"><div className="font-medium">{i.name}</div>
                    <span className={cn("rounded-sm border px-1.5 py-0.5 font-mono text-[10px] uppercase", i.status === "demo_connected" ? "border-signal-ok/40 text-signal-ok" : "border-line-strong text-fg-dim")}>{i.status === "demo_connected" ? "Connected · demo" : "Not connected"}</span></div>
                  <p className="mt-1 text-sm text-fg-muted">{i.description}</p>
                  {i.lastSync && <div className="mt-1 font-mono text-[10px] text-fg-dim">Last sync {i.lastSync.slice(0, 16).replace("T", " ")}</div>}
                  <div className="mt-3">{i.status === "demo_connected" ? <button className={btnGhost} onClick={() => set(i.id, "not_connected")}>Disconnect</button> : <button className={btnPrimary} onClick={() => setOpen(i)}>Connect</button>}</div>
                </div>
              ))}
            </div>
          </div>
        ))}
        <Panel title="CRM sync status">
          <div className="space-y-1.5">{all.map(({ mp }) => <div key={mp.id} className="flex justify-between border-b border-line py-1.5 text-sm"><span>{mp.subject.name}</span><span className={cn("font-mono text-xs", mp.crmStatus === "synced" ? "text-signal-ok" : "text-fg-dim")}>{mp.crmStatus.replace("_", " ")}</span></div>)}</div>
        </Panel>
      </div>
      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="border-line bg-panel">
          {open && (<>
            <DialogHeader><DialogTitle>Connect {open.name}</DialogTitle><DialogDescription>A live connection is authorized by a workspace admin through the {open.name} consent screen. Credentials are stored securely and never exposed to the browser.</DialogDescription></DialogHeader>
            <ul className="space-y-1 text-sm text-fg-muted">
              <li>› Scope: {open.category === "CRM" ? "contacts, deals, notes (write)" : open.category === "Enrichment" ? "company & contact firmographics (read)" : open.id === "linkedin" ? "authorized profile access where permitted" : "read / post as configured"}</li>
              <li>› Data from this source is tagged by origin in the Evidence Ledger.</li>
              {open.category === "Enrichment" && <li>› Enrichment data is never used as behavioral evidence.</li>}
            </ul>
            <div className="flex gap-2"><button className={btnPrimary} onClick={() => { set(open.id, "demo_connected"); toast.success(`${open.name} connected in demo mode.`); setOpen(null); }}>Connect in demo mode</button><button className={btnGhost} onClick={() => { toast.info("Ask your workspace admin to authorize this connector for live data."); setOpen(null); }}>Request live connection</button></div>
          </>)}
        </DialogContent>
      </Dialog>
    </div>
  );
}
