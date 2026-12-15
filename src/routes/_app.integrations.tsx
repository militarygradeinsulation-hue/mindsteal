import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { publicStorefrontReadiness } from "@/lib/mindprint/public-commerce.functions";
import { scannerProviderHealth } from "@/lib/mindprint/scanner-provider-health.functions";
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
  const stored = useStore((s) => s.integrations);
  // Saved connector cards can predate the current provider configuration.
  const list = stored.map(i => i.id === "firecrawl" ? { ...i, name: "Firecrawl / Lovable", description: "Public bios, articles and transcripts through Firecrawl and the Lovable-managed connection." } : i);
  const all = useAllModels();
  const [open, setOpen] = useState<Integration | null>(null);
  const getReadiness = useServerFn(publicStorefrontReadiness);
  const checkProviders = useServerFn(scannerProviderHealth);
  const [providerHealth, setProviderHealth] = useState<Awaited<ReturnType<typeof checkProviders>> | null>(null);
  const [checkingProviders, setCheckingProviders] = useState(false);
  const runProviderChecks = async () => {
    if (checkingProviders) return;
    setCheckingProviders(true);
    try {
      const result = await checkProviders();
      setProviderHealth(result);
      if (!result.authorized) toast.error("Only the owner can test the scanner connections.");
    } catch { toast.error("Could not test scanner connections. Try again later."); }
    finally { setCheckingProviders(false); }
  };
  const [readiness, setReadiness] = useState<Awaited<ReturnType<typeof getReadiness>> | null>(null);
  useEffect(() => {
    let current = true;
    void getReadiness().then((value) => { if (current) setReadiness(value); }).catch(() => { if (current) setReadiness(null); });
    return () => { current = false; };
  }, [getReadiness]);
  const cats = Array.from(new Set(list.map((i) => i.category)));
  const set = (id: string, status: Integration["status"]) => {
    setState((s) => ({ ...s, integrations: s.integrations.map((i) => i.id === id ? { ...i, status, lastSync: status === "demo_connected" ? new Date().toISOString() : undefined } : i) }));
    audit(status === "demo_connected" ? "Connected integration (demo)" : "Disconnected integration", id);
  };
  return (
    <div>
      <PageHeader eyebrow="Workflow" title="Integrations" description="Live connections require authorization by a workspace admin. Demo mode simulates connected states so every workflow can be tested." />
      <div className="space-y-8">
        <Panel title="Free Intelligence Outreach | Email Campaign Studio">
          <p className="text-sm leading-6 text-fg-muted">
            Create free report outreach drafts, tailor them by industry, preview the actual email, send a test to your approved inbox, and launch to a permissioned Resend segment after explicit approval.
            Imported Mindprint leads remain separate from email subscriptions.
          </p>
          <Link to="/campaigns" className="ms-action ms-action-primary mt-4 inline-flex min-h-11 items-center px-4 py-2 text-sm font-semibold">
            Open Campaign Studio
          </Link>
          <p className="mt-3 text-xs text-fg-dim">Owner-only. Required server settings are shown inside Campaign Studio. No bulk campaigns are sent automatically.</p>
        </Panel>
        <Panel title="Public Mindprint storefront | scan → pay → email">
          {!readiness ? <p className="text-sm text-fg-muted">Checking live server integration readiness...</p> :
            !readiness.authorized ? <p className="text-sm text-fg-muted">Only the site owner can view production purchase readiness.</p> :
            <div className="space-y-4">
              <p className="text-xs leading-6 text-fg-muted">Configuration only: these indicators show whether server credentials are present. They are not proof an API is currently responding.</p>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  ["Database", readiness.databaseReachable],
                  ["Firecrawl API", readiness.configured.firecrawl],
                  ["Perplexity discovery", readiness.configured.perplexity],
                  ["Scrape.do API", readiness.configured.scrapedo],
                  ["Public web reader", readiness.configured.publicReader],
                  ["AI analysis", readiness.configured.ai],
                  ["Secure session", readiness.configured.sessions],
                  ["Stripe API", readiness.configured.stripe],
                  ["Stripe webhook", readiness.configured.stripeWebhook],
                  ["Resend email", readiness.configured.resend],
                  ["Sender address", readiness.configured.verifiedSenderConfigured],
                ].map(([label, enabled]) => (
                  <div key={String(label)} className="flex flex-wrap items-center justify-between gap-2 border border-line bg-black p-3 text-xs">
                    <span>{label}</span>
                    <span className={enabled ? "text-signal-ok" : "text-amber"}>{enabled ? "Configured" : "Needs setup"}</span>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-3 text-xs">
                <span>Public scanning: <strong className={readiness.scanReady ? "text-signal-ok" : "text-amber"}>{readiness.scanReady ? "Ready" : "Not fully ready"}</strong></span>
                <span>Checkout and delivery: <strong className={readiness.checkoutReady ? "text-signal-ok" : "text-amber"}>{readiness.checkoutReady ? "Configured; test required" : "Not enabled"}</strong></span>
                <span>Orders delivered: <strong>{readiness.counts.delivered}</strong></span>
                <span>Delivery failures: <strong>{readiness.counts.delivery_failed}</strong></span>
                <span>Unfinished orders: <strong>{readiness.counts.checkout + readiness.counts.paid + readiness.counts.delivering}</strong></span>
              </div>
              <div className="space-y-3 border border-line bg-panel-2 p-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div><h3 className="text-sm font-semibold">Live page-retrieval tests</h3>
                    <p className="text-xs text-fg-muted">Only runs on your click. Uses one public test URL across the free and built-in readers, plus optional hosted Aetheris Crawl, Firecrawl, and Scrape.do. Provider charges may apply.</p></div>
                  <button type="button" className={btnPrimary} disabled={checkingProviders} onClick={() => void runProviderChecks()}>
                    {checkingProviders ? "Testing…" : "Test scanner APIs"}
                  </button>
                </div>
                {providerHealth && (providerHealth.authorized ? <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                  {providerHealth.services.map(service => <div key={service.service} className="border border-line p-3 text-xs">
                    <strong className="block text-fg">{service.service === "web_reader" ? "Public web reader" : service.service === "aetheris_internal" ? "Aetheris built-in reader" : service.service === "aetheris_crawl" ? "Aetheris Crawl (hosted)" : service.service === "firecrawl" ? "Firecrawl" : "Scrape.do"}</strong>
                    <span className={service.healthy ? "text-signal-ok" : "text-amber"}>{service.healthy ? "Connected and readable" : !service.configured ? service.service === "aetheris_crawl" ? "Needs server URL" : "Key missing" : "Request failed or unreadable"}</span>
                    <p className="mt-1 text-fg-muted">{service.status !== null ? "HTTP " + service.status + " · " : ""}{service.readableCharacters.toLocaleString()} readable characters{service.failure ? " · " + service.failure.replaceAll("_", " ") : ""}</p>
                  </div>)}
                  <p className="col-span-full text-xs text-fg-dim">These checks prove only that the providers can read one public page. They do not guarantee LinkedIn access or deep-report quality. Checked {new Date(providerHealth.checkedAt).toLocaleString()}.</p>
                </div> : <p className="text-xs text-amber">Only the site owner can run these tests.</p>)}
              </div>
              <p className="text-xs leading-6 text-fg-muted">The demo connector cards below do not activate real Stripe, email, Firecrawl, or LinkedIn access.</p>
              <div className="flex flex-wrap gap-4 text-xs text-amber">
                <a href="https://lovable.dev/projects/079f0929-6b92-4a8a-b9c7-b3278d4a8006" target="_blank" rel="noreferrer noopener" className="underline underline-offset-4">Open Lovable project settings</a>
                <a href="https://docs.lovable.dev/integrations/stripe" target="_blank" rel="noreferrer noopener" className="underline underline-offset-4">Stripe setup</a>
                <a href="https://docs.lovable.dev/integrations/resend" target="_blank" rel="noreferrer noopener" className="underline underline-offset-4">Resend setup</a>
              </div>
            </div>
          }
        </Panel>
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
