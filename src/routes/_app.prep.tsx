import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { Printer, Send, CalendarPlus, Database } from "lucide-react";
import { Empty, PageHeader, btnGhost, btnPrimary, inputCls, useMindprint } from "@/components/mp/kit";
import { MeetingBrief } from "@/components/mp/brief";
import { audit, setState, uid, useStore } from "@/lib/mindprint/store";
import { printPage, autoPrint } from "@/lib/utils";
import { useEffect } from "react";
import { InteractionLedger } from "@/components/mp/interaction-ledger";

export const Route = createFileRoute("/_app/prep")({
  validateSearch: (s: Record<string, unknown>): { mp?: string } => ({ mp: typeof s.mp === "string" ? s.mp : undefined }),
  head: () => ({
    meta: [
      { title: "Meeting Prep — MINDPRINT" },
      { name: "description", content: "One-page executive meeting brief built from observable evidence." },
      { property: "og:title", content: "MINDPRINT Meeting Brief" },
      { property: "og:description", content: "30-second read, do/don't, proof to bring, questions and next step." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Prep,
});

function Prep() {
  const { mp: mpId } = Route.useSearch();
  const mps = useStore((s) => s.mindprints);
  const integrations = useStore((s) => s.integrations);
  const navigate = useNavigate();
  const id = mpId ?? mps[0]?.id ?? "";
  const { mp, model } = useMindprint(id);
  useEffect(() => { if (mp) autoPrint(); }, [!!mp]);
  const isOn = (i: string) => integrations.find((x) => x.id === i)?.status === "demo_connected";

  const crm = () => {
    if (!mp) return;
    if (!isOn("hubspot") && !isOn("salesforce") && !isOn("pipedrive")) { toast.error("No CRM connected.", { action: { label: "Connect", onClick: () => navigate({ to: "/integrations" }) } }); return; }
    setState((s) => ({ ...s, mindprints: s.mindprints.map((m) => m.id === mp.id ? { ...m, crmStatus: "synced" } : m) }));
    audit("Exported brief to CRM", mp.subject.name); toast.success("Brief attached to CRM contact (demo sync).");
  };
  const slack = () => { if (!isOn("slack")) { toast.error("Slack not connected.", { action: { label: "Connect", onClick: () => navigate({ to: "/integrations" }) } }); return; } audit("Sent brief to Slack", mp?.subject.name); toast.success("Brief sent to #deal-prep (demo)."); };
  const remind = () => {
    if (!mp) return;
    const at = new Date(Date.now() + 2 * 86400000).toISOString();
    setState((s) => ({ ...s, reminders: [...s.reminders, { id: uid("r"), mindprintId: mp.id, title: `Prep: ${mp.subject.name}`, at }] }));
    toast.success(isOn("gcal") ? "Prep reminder added to Google Calendar (demo)." : "Prep reminder saved locally. Connect Google Calendar to sync.");
  };

  return (
    <div>
      <PageHeader eyebrow="Meeting Prep" title="Executive meeting brief" actions={<>
        <select className={inputCls + " w-56"} value={id} onChange={(e) => navigate({ to: "/prep", search: { mp: e.target.value } })} aria-label="Select Mindprint">{mps.map((m) => <option key={m.id} value={m.id}>{m.subject.name}</option>)}</select>
        <button className={btnGhost} onClick={crm}><Database className="h-4 w-4" />Export to CRM</button>
        <button className={btnGhost} onClick={slack}><Send className="h-4 w-4" />Slack</button>
        <button className={btnGhost} onClick={remind}><CalendarPlus className="h-4 w-4" />Reminder</button>
        <button className={btnPrimary} onClick={printPage}><Printer className="h-4 w-4" />Print</button>
      </>} />
      {mp && model ? <><MeetingBrief mp={mp} m={model} /><div className="print:hidden"><InteractionLedger mp={mp} tool="prep" className="mt-6" title="After the meeting: what happened" placeholder="What they said or did, e.g. asked for a rollback plan before price" /></div></> : <Empty title="No Mindprint selected"><Link to="/scan" className="text-amber underline">Create one</Link></Empty>}
    </div>
  );
}
