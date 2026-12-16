import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useWorkspaceHandoff } from "@/components/mp/workspace-network";
import { toast } from "sonner";
import { Copy, AlertTriangle, ShieldCheck } from "lucide-react";
import { PageHeader, Panel, btnGhost, btnPrimary, inputCls, useMindprint } from "@/components/mp/kit";
import { VARIANTS, generateVariant, mimicryCheck } from "@/lib/mindprint/generators";
import { useStore } from "@/lib/mindprint/store";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { InteractionLedger, logInteraction } from "@/components/mp/interaction-ledger";
import { priorResult } from "@/lib/mindprint/interaction-log";

export const Route = createFileRoute("/_app/messages")({
  validateSearch: (s: Record<string, unknown>): { mp?: string } => ({ mp: typeof s.mp === "string" ? s.mp : undefined }),
  head: () => ({
    meta: [
      { title: "Message Lab — MINDPRINT" },
      { name: "description", content: "Adapt message structure and framing to observable communication preferences — without impersonation." },
      { property: "og:title", content: "MINDPRINT Message Lab" },
      { property: "og:description", content: "Six adapted variants with annotated reasons and a mimicry guardrail." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Lab,
});

function Lab() {
  const { mp: mpId } = Route.useSearch();
  const mps = useStore((s) => s.mindprints);
  const playbooks = useStore((s) => s.playbooks);
  const gmailOn = useStore((s) => s.integrations.find((i) => i.id === "gmail")?.status === "demo_connected");
  const navigate = useNavigate();
  const { setDraft } = useWorkspaceHandoff();
  const id = mpId ?? mps[0]?.id ?? "";
  const { mp, model } = useMindprint(id);
  const [rough, setRough] = useState("I think our platform could maybe help your team. We helped a carrier reduce detention time by 18% in a 60-day pilot. Would you be open to a 20 minute call next week?");
  const [reasons, setReasons] = useState(true);
  const [generated, setGenerated] = useState<{ personId: string; variants: ReturnType<typeof generateVariant>[] } | null>(null);
  const out = generated?.personId === id ? generated.variants : null;

  const gen = () => { if (!mp || !model) return; setGenerated({ personId: id, variants: VARIANTS.map((v) => generateVariant(v, rough, model, mp)) }); };
  const inputCheck = mp ? mimicryCheck(rough, mp) : { hits: [], excessive: false };

  return (
    <div>
      <PageHeader eyebrow="Message Lab" title="Adapt structure, not identity" description="Variants adapt structure and framing to observable preferences. MINDPRINT never writes as the person or copies their unique phrasing." actions={
        <select className={inputCls + " w-56"} value={id} onChange={(e) => { setGenerated(null); navigate({ to: "/messages", search: { mp: e.target.value } }); }} aria-label="Recipient">{mps.map((m) => <option key={m.id} value={m.id}>To: {m.subject.name}</option>)}</select>} />
      <div className="grid gap-6 xl:grid-cols-3">
        <Panel title="Your rough message" className="xl:col-span-1">
          <textarea className={cn(inputCls, "min-h-48")} value={rough} onChange={(e) => setRough(e.target.value)} />
          <div className="mt-2 flex flex-wrap gap-1.5">{playbooks.map((p) => <button key={p.id} className="rounded-sm border border-line px-2 py-0.5 text-[11px] text-fg-muted hover:text-amber" onClick={() => setRough(p.body)}>{p.name}</button>)}</div>
          {inputCheck.excessive && <div className="mt-3 flex gap-2 rounded-sm border border-danger/40 bg-danger/10 p-2 text-xs"><AlertTriangle className="h-4 w-4 shrink-0 text-danger" />Too much mimicry: your draft reuses {inputCheck.hits.length} of their exact phrases. Rewrite in your own words.</div>}
          <label className="mt-4 flex items-center justify-between text-sm">Show adaptation reasons <Switch checked={reasons} onCheckedChange={setReasons} /></label>
          <button className={cn(btnPrimary, "mt-4 w-full")} onClick={gen}>Generate variants</button>
          <div className="mt-3 flex items-start gap-2 text-[11px] text-fg-dim"><ShieldCheck className="h-3.5 w-3.5 shrink-0 text-signal-ok" />Guardrail active: variants are checked for 4-word overlaps with the recipient's published text.</div>
        </Panel>
        <div className="grid gap-4 md:grid-cols-2 xl:col-span-2">
          {!out && <div className="col-span-full rounded-md border border-dashed border-line-strong p-10 text-center text-sm text-fg-muted">Generate to see six adapted variants for {mp?.subject.name}.</div>}
          {out?.map((o, i) => {
            const mc = mp ? mimicryCheck(o.text, mp) : { hits: [], excessive: false };
            const before = mp ? priorResult(mp, o.text) : undefined;
            return (
              <Panel key={VARIANTS[i]} title={VARIANTS[i]} action={<button aria-label="Copy" className="text-fg-dim hover:text-amber" onClick={() => { navigator.clipboard?.writeText(o.text); if (mp) logInteraction(mp, { tool: "messages", kind: "sent", text: o.text }); toast.success("Copied and logged. Mark how it went in the log below."); }}><Copy className="h-4 w-4" /></button>}>
                {before && <div className={cn("mb-2 rounded-sm border px-2 py-1 text-xs", before.result === "missed" ? "border-danger/40 text-danger" : "border-signal-ok/40 text-signal-ok")}>A similar line {before.result} on {before.at.slice(0, 10)} (logged in the learning loop).</div>}
                <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed">{o.text}</pre>
                <button type="button" className={cn(btnGhost, "mt-2")} disabled={!mp || mp.demo || mc.excessive} onClick={() => { if (!mp || mp.demo || mc.excessive) return; setDraft({personId:mp.id,text:o.text}); void navigate({to:"/simulator",search:{mp:mp.id}}); }}>Rehearse this draft in Simulator</button>
                {mc.excessive && <div className="mt-2 text-xs text-danger">Mimicry guardrail: reuses their phrasing ({mc.hits.slice(0, 2).join("; ")}). Edit before sending.</div>}
                {reasons && <ul className="mt-3 space-y-1 border-t border-line pt-2 text-xs text-fg-muted">{o.reasons.map((r) => <li key={r} className={r.startsWith("Warning") ? "text-gold-2" : ""}>› {r}</li>)}</ul>}
              </Panel>
            );
          })}
          {out && <button className={cn(btnGhost, "col-span-full")} onClick={() => toast.success(gmailOn ? "Draft saved to Gmail (demo)." : "Gmail isn't connected. Connect it in Integrations to save drafts.")}>Send best variant to Gmail drafts</button>}
        </div>
      </div>
      {mp && <InteractionLedger mp={mp} tool="messages" className="mt-6" placeholder="A line you sent, or how they replied" />}
    </div>
  );
}
