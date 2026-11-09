import { createFileRoute, redirect } from "@tanstack/react-router";
import { checkUnlocked } from "@/lib/gate.functions";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowUpRight, CheckCircle2, CircleAlert, FilePenLine, Mail, RefreshCw, Save, Send, ShieldCheck, Users, XCircle } from "lucide-react";
import {
  FREE_INTELLIGENCE_TEMPLATE, loadCampaignStudio, saveCampaignDraft, sendCampaignTest, launchCampaign,
  type CampaignRow, type CampaignStudioData,
} from "@/lib/mindprint/campaign-studio.functions";

export const Route = createFileRoute("/_app/campaigns")({
  beforeLoad: async () => {
    const { user } = await checkUnlocked();
    if (user !== "owner") throw redirect({ to: "/overview" });
  },
  head: () => ({ meta: [
    { title: "Campaign Studio | Mindprint by Aetheris" },
    { name: "description", content: "Private Mindprint campaign drafts, test deliveries, and approved audience broadcasts." },
    { property: "og:title", content: "Campaign Studio | Mindprint by Aetheris" },
    { property: "og:description", content: "Private Mindprint campaign drafts, test deliveries, and approved audience broadcasts." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex, nofollow, noarchive" },
  ] }),
  component: CampaignStudio,
});
const input = "w-full min-w-0 rounded-lg border border-white/20 bg-[#0b0d13] px-3 py-3 text-sm text-white outline-none placeholder:text-white/35 focus-visible:border-[#e6ad86] focus-visible:ring-2 focus-visible:ring-[#e6ad86]/20";
const btn = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[#d39266]/55 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#d39266]/15 disabled:cursor-not-allowed disabled:opacity-35";
const label = "mb-2 block font-mono text-[11px] uppercase tracking-wider text-white/60";
const formatDate = (date: string | null) => date ? new Date(date).toLocaleString() : "Not yet";
const writingTemplates = [
  {
    label: "General CEO",
    subject: FREE_INTELLIGENCE_TEMPLATE.subject,
    body: FREE_INTELLIGENCE_TEMPLATE.body,
  },
  {
    label: "Manufacturing",
    subject: "Free look: where manufacturing margin may be escaping",
    body: "Your operational dashboard can look strong while quotes, handoffs and follow-through eat into margin. That's the gap I'm studying.\n\nI’m offering a free, source-backed intelligence preview that highlights potential friction in how a manufacturing company converts opportunities into actual business.\n\nYou verify the observations. If they do not hold up, we stop there.\n\nStop Guessing. Start Knowing.\nhttps://mindsteal.lovable.app/#qualification-rules-heading",
  },
  {
    label: "Professional services",
    subject: "A free look at the gap between leads and signed work",
    body: "A full pipeline is not the same as a healthy return. I'm studying where professional services firms lose momentum between marketing activity, sales conversations and closed engagements.\n\nI can share a no-cost intelligence preview based on attributable evidence. You challenge the findings. There is no obligation to go further.\n\nStop Guessing. Start Knowing.\nhttps://mindsteal.lovable.app/#qualification-rules-heading",
  },
  {
    label: "Engineering / IT",
    subject: "Free intelligence preview: handoffs, deals and delivery friction",
    body: "More activity in the CRM does not automatically mean better deals or smoother delivery. For engineering and technology firms, I look for signals of friction between positioning, the buying conversation and execution.\n\nI'm offering a free preview with source-linked assumptions that you can verify. If the evidence doesn't earn your attention, we stop there.\n\nStop Guessing. Start Knowing.\nhttps://mindsteal.lovable.app/#qualification-rules-heading",
  },
] as const;

function Readiness({ label: title, active }: { label: string; active: boolean }) {
  return <div className="flex items-center gap-2 text-xs text-white/75">
    {active ? <CheckCircle2 size={14} className="shrink-0 text-emerald-400" /> : <CircleAlert size={14} className="shrink-0 text-amber" />}
    <span>{title}: <strong className={active ? "text-emerald-300" : "text-[#e6ad86]"}>{active ? "Configured" : "Not configured"}</strong></span>
  </div>;
}

function CampaignStudio() {
  const [status, setStatus] = useState<CampaignStudioData | null>(null);
  const [selectedId, setSelectedId] = useState<string | undefined>();
  const [name, setName] = useState("Free intelligence / Proof first");
  const [subject, setSubject] = useState<string>(FREE_INTELLIGENCE_TEMPLATE.subject);
  const [bodyText, setBodyText] = useState<string>(FREE_INTELLIGENCE_TEMPLATE.body);
  const [segmentId, setSegmentId] = useState("");
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const [confirmedSegment, setConfirmedSegment] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [showLaunch, setShowLaunch] = useState(false);
  const selected = status?.drafts.find(item => item.id === selectedId);
  const cleanDraft = !!selected && !dirty && selected.status === "draft";
  const canTest = !!(cleanDraft && status?.configured.resend && status?.configured.sender &&
    status?.configured.testAddress && status?.configured.mailingAddress);
  const canLaunch = !!(canTest && selected?.test_sent_at && segmentId &&
    status?.segments.some(s => s.id === segmentId));

  const refresh = useCallback(async () => {
    setError("");
    try {
      const next = await loadCampaignStudio();
      setStatus(next);
      return next;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load campaign status.");
      return null;
    }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  function select(row: CampaignRow) {
    setSelectedId(row.id); setName(row.name); setSubject(row.subject);
    setBodyText(row.body_text); setSegmentId(row.segment_id || "");
    setDirty(false); setShowLaunch(false); setConfirmedSegment(false);
    setConfirmation(""); setError("");
  }
  function fresh() {
    setSelectedId(undefined); setName("Free intelligence / Proof first");
    setSubject(FREE_INTELLIGENCE_TEMPLATE.subject); setBodyText(FREE_INTELLIGENCE_TEMPLATE.body);
    setSegmentId(""); setDirty(true); setShowLaunch(false);
    setConfirmedSegment(false); setConfirmation("");
  }
  async function save() {
    if (pending) return;
    setPending("save"); setError("");
    try {
      const res = await saveCampaignDraft({ data: { id: selectedId, name, subject, bodyText, segmentId } });
      const next = await refresh();
      const saved = next?.drafts.find(item => item.id === res.id);
      if (saved) select(saved);
      else { setSelectedId(res.id); setDirty(false); }
      toast.success("Draft saved. No email has been sent.");
    } catch (e) { setError(e instanceof Error ? e.message : "Draft could not be saved."); }
    finally { setPending(""); }
  }
  async function test() {
    if (!selectedId || !canTest || pending) return;
    setPending("test"); setError("");
    try {
      const result = await sendCampaignTest({ data: { id: selectedId } });
      await refresh();
      toast.success("Test accepted for " + result.recipient + ". Verify your inbox before launching.");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not send test."); }
    finally { setPending(""); }
  }
  async function launch() {
    if (!selectedId || !canLaunch || !confirmedSegment ||
      confirmation !== "SEND TO OPTED-IN SEGMENT" || pending) return;
    setPending("launch"); setError("");
    try {
      const result = await launchCampaign({ data: {
        id: selectedId, verifiedAudience: true,
        confirmation: "SEND TO OPTED-IN SEGMENT",
      } });
      await refresh();
      toast.success("Resend accepted the broadcast. ID: " + result.broadcastId);
      setShowLaunch(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Campaign outcome unknown. Check Resend.");
      await refresh();
    } finally { setPending(""); }
  }
  return <div className="space-y-7 pb-14">
    <header className="flex flex-wrap items-end justify-between gap-4 border-b border-white/15 pb-6">
      <div>
        <p className="font-mono text-xs uppercase tracking-[.16em] text-[#e6ad86]">Private / Owner-only</p>
        <h1 className="mt-2 font-display text-3xl text-white sm:text-4xl">Campaign Studio</h1>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-white/65">
          Give away intelligence, not a pitch. Create a no-cost report offer, preview it, send a test to your own address, and deliberately launch to a permitted Resend audience.
        </p>
      </div>
      <button type="button" onClick={() => { void refresh(); }} className={btn} disabled={!!pending}>
        <RefreshCw size={16} /> Refresh status
      </button>
    </header>

    {error && <div role="alert" className="rounded-xl border border-red-500/45 bg-red-950/20 p-4 text-sm text-red-200">{error}</div>}
    {!status ? <p className="text-sm text-white/65">Loading email configuration and drafts…</p> : <>
      <div className="grid gap-4 lg:grid-cols-[1fr_1.3fr]">
        <div className="rounded-xl border border-[#d39266]/30 bg-[#11151d] p-5">
          <div className="flex items-center gap-2 text-sm font-semibold"><Mail size={17} className="text-[#e6ad86]" /> Email connection</div>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <Readiness label="Resend API" active={status.configured.resend} />
            <Readiness label="Sender address setting" active={status.configured.sender} />
            <Readiness label="Test inbox" active={status.configured.testAddress} />
            <Readiness label="Business address" active={status.configured.mailingAddress} />
          </div>
          {status.providerError && <p role="alert" className="mt-3 text-xs text-amber">{status.providerError}</p>}
          <p className="mt-4 text-xs leading-5 text-white/55">
            Server secrets: RESEND_API_KEY, CAMPAIGN_FROM_EMAIL, CAMPAIGN_TEST_EMAIL, CAMPAIGN_POSTAL_ADDRESS; optionally CAMPAIGN_REPLY_TO. Never put the API key in a browser form.
          </p>
        </div>
        <div className="rounded-xl border border-[#d39266]/30 bg-[#11151d] p-5">
          <div className="flex items-center gap-2 text-sm font-semibold"><Users size={17} className="text-[#e6ad86]" /> Audience separation</div>
          <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
            <div><div className="text-3xl font-bold tabular-nums">{status.importedContacts.toLocaleString()}</div>
              <p className="mt-1 text-xs text-white/55">Imported Mindprint contacts for research</p></div>
            <div className="text-right"><div className="text-3xl font-bold tabular-nums">{status.segments.length}</div>
              <p className="mt-1 text-xs text-white/55">Resend audience segments found</p></div>
          </div>
          <p className="mt-4 text-xs leading-5 text-white/65">
            Imported contacts are not automatically enrolled. List broadcasts go only to your selected Resend segment, which must contain contacts eligible to receive promotional outreach. Requested free-report delivery remains separate.
          </p>
          <a href="https://resend.com/segments" target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#e6ad86] underline underline-offset-4">Manage Resend segments <ArrowUpRight size={13} /></a>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="min-w-0 rounded-xl border border-white/15 bg-[#0b0d12] p-4">
          <div className="flex items-center justify-between gap-3"><h2 className="font-semibold">Saved drafts</h2>
            <button type="button" className={btn} onClick={fresh} disabled={!!pending}><FilePenLine size={14} /> New</button>
          </div>
          <div className="mt-4 space-y-2">
            {!status.drafts.length && <p className="text-sm leading-6 text-white/50">No drafts yet. Start with the free intelligence template.</p>}
            {status.drafts.map(item => <button key={item.id} type="button" onClick={() => select(item)} disabled={!!pending}
              className={"w-full min-w-0 rounded-lg border p-3 text-left text-sm " +
                (selectedId === item.id ? "border-[#d39266] bg-[#d39266]/10" : "border-white/10 bg-white/[.025] hover:border-[#d39266]/50")}>
              <span className="block truncate font-semibold">{item.name}</span>
              <span className="mt-2 block text-xs text-white/55">{item.status} · {new Date(item.updated_at).toLocaleDateString()}</span>
            </button>)}
          </div>
        </aside>
        <section className="min-w-0 rounded-xl border border-white/15 bg-[#10131a] p-4 sm:p-6" aria-label="Compose campaign">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h2 className="text-xl font-semibold">Write the free offer</h2><p className="mt-2 text-xs text-white/55">A draft cannot launch without a test and manual approval.</p></div>
            <span className="rounded-full border border-white/25 px-3 py-1 font-mono text-xs uppercase text-white/70">{selected?.status || "new draft"}</span>
          </div>
          <div className="mt-5">
            <p className={label}>Start with an industry-specific free intelligence message</p>
            <div className="flex flex-wrap gap-2">
              {writingTemplates.map(template => <button key={template.label} type="button" className={btn+" !min-h-9 !px-3 !text-xs"}
                disabled={!!pending || selected?.status !== "draft" && !!selected}
                onClick={() => { setSubject(template.subject); setBodyText(template.body); setName("Free intelligence / "+template.label); setDirty(true); }}>
                {template.label}
              </button>)}
            </div>
            <p className="mt-2 text-xs leading-5 text-white/50">These are outreach drafts, not claims that a particular company has a verified problem. Review evidence and segment permission before sending.</p>
          </div>
          <div className="mt-5 space-y-4">
            <div><label className={label} htmlFor="campaign-name">Internal campaign name</label>
              <input id="campaign-name" className={input} value={name} maxLength={120} disabled={selected?.status !== "draft" && !!selected}
                onChange={e => { setName(e.target.value); setDirty(true); }}/></div>
            <div><label className={label} htmlFor="campaign-subject">Email subject</label>
              <input id="campaign-subject" className={input} value={subject} maxLength={160} disabled={selected?.status !== "draft" && !!selected}
                onChange={e => { setSubject(e.target.value); setDirty(true); }}/></div>
            <div><label className={label} htmlFor="campaign-body">Message</label>
              <textarea id="campaign-body" className={input+" min-h-56 resize-y leading-7"} value={bodyText} maxLength={12000}
                disabled={selected?.status !== "draft" && !!selected}
                onChange={e => { setBodyText(e.target.value); setDirty(true); }}/></div>
            <div>
              <label className={label} htmlFor="campaign-segment">Eligible Resend segment</label>
              <select id="campaign-segment" className={input} value={segmentId}
                disabled={selected?.status !== "draft" && !!selected} onChange={e => { setSegmentId(e.target.value); setDirty(true); }}>
                <option value="">Select a permitted audience</option>
                {status.segments.map(segment => <option key={segment.id} value={segment.id}>{segment.name}</option>)}
              </select>
              {!status.segments.length && <p className="mt-2 text-xs text-[#e6ad86]">No Resend audience segments are available. Draft and preview are still supported; bulk sending is disabled.</p>}
            </div>
            <div className="rounded-lg border border-white/15 bg-black/25 p-4">
              <p className={label}>Email preview</p>
              <div className="rounded-lg bg-[#f8f8f6] p-4 text-[#1b222d]">
                <h3 className="break-words text-base font-bold">{subject}</h3>
                <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-7">{bodyText}</p>
                <p className="mt-5 border-t border-black/15 pt-3 text-xs text-black/55">Aetheris Technology · Business address and unsubscribe link are appended to live broadcasts by the server.</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 border-t border-white/15 pt-5">
              <button type="button" className={btn+" border-[#e6ad86] bg-[#e6ad86]/10"} disabled={!!pending || selected?.status !== "draft" && !!selected}
                onClick={() => { void save(); }}><Save size={17}/>{pending==="save"?"Saving…":"Save draft"}</button>
              <button type="button" className={btn} disabled={!canTest || !!pending} onClick={() => { void test(); }}>
                <Mail size={17}/>{pending==="test"?"Sending test…":"Send test to my inbox"}
              </button>
              <button type="button" className={btn+" border-emerald-500/55"} disabled={!canLaunch || !!pending}
                onClick={() => { setShowLaunch(true); setConfirmation(""); setConfirmedSegment(false); }}>
                <Send size={17}/> Approve & launch
              </button>
            </div>
            {dirty && <p className="text-xs text-[#e6ad86]">Save changes before sending a test or approving launch.</p>}
            {selected && <p className="text-xs text-white/55">Last test: {formatDate(selected.test_sent_at)} · Queued: {formatDate(selected.queued_at)}{selected.last_error ? " · "+selected.last_error : ""}</p>}
          </div>
        </section>
      </div>

      <section className="rounded-xl border border-[#d39266]/30 bg-[#d39266]/5 p-5 text-sm leading-7 text-white/75">
        <div className="flex items-center gap-2 font-semibold text-white"><ShieldCheck size={17} className="text-[#e6ad86]"/> Sending rules</div>
        This studio makes the offer free, not the list permissionless. It does not automatically contact imported leads. A free report someone requested can be delivered through the existing transactional route. Broadcasts use explicit approved segments and include a mailing address and Resend-managed unsubscribe.
      </section>
    </>}
    {showLaunch && selected && <div role="dialog" aria-modal="true" aria-labelledby="launch-title" className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4">
      <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#d39266]/60 bg-[#11161f] p-5 shadow-2xl sm:p-7">
        <div className="flex justify-between gap-4"><h2 id="launch-title" className="text-xl font-bold">Confirm broadcast launch</h2>
          <button type="button" aria-label="Close confirmation" onClick={() => setShowLaunch(false)}><XCircle size={20}/></button></div>
        <p className="mt-3 text-sm leading-6 text-white/70">You are about to request sending the tested free-offer message to the selected Resend segment. This is an external action and cannot be undone for delivered messages.</p>
        <p className="mt-3 text-sm text-[#e6ad86]">Audience: {status?.segments.find(s => s.id === segmentId)?.name || "Unknown"}</p>
        <label className="mt-5 flex items-start gap-3 text-sm leading-6 text-white/80">
          <input type="checkbox" className="mt-1" checked={confirmedSegment} onChange={e => setConfirmedSegment(e.target.checked)}/>
          I verified that this segment contains recipients permitted to receive this outreach, with no imported contacts silently enrolled.
        </label>
        <label className="mt-5 block text-xs text-white/65">Type SEND TO OPTED-IN SEGMENT to confirm</label>
        <input autoComplete="off" className={input+" mt-2"} value={confirmation} onChange={e => setConfirmation(e.target.value)} />
        <div className="mt-5 flex flex-wrap gap-3">
          <button type="button" className={btn+" border-emerald-400"} disabled={!!pending || !confirmedSegment || confirmation !== "SEND TO OPTED-IN SEGMENT"}
            onClick={() => { void launch(); }}>{pending==="launch"?"Sending…":"Confirm & send to segment"}</button>
          <button type="button" className={btn} onClick={() => setShowLaunch(false)} disabled={!!pending}>Cancel</button>
        </div>
      </div>
    </div>}
  </div>;
}
