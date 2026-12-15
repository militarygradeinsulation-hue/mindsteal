import { useState } from "react";
import { ArrowUpRight, Building2, Copy, RotateCcw, Target } from "lucide-react";
import { toast } from "sonner";
import { partnershipDM } from "@/lib/mindprint/partnership-dm";
import type { CompetitiveLandscape } from "@/lib/mindprint/types";

const unavailable = "No reliable competitor matches were established. Confirm the employer or run a new public research scan. We will not invent names to fill three slots.";

function safeLink(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !!url.hostname && !url.username && !url.password && !url.port
      ? url.href : null;
  } catch { return null; }
}

function CompanyUrls({ website, linkedIn, label }: {
  website?: string; linkedIn?: string; label: string;
}) {
  const official = safeLink(website), companyPage = safeLink(linkedIn);
  const links = [
    ...(official ? [{ label: "Company website", href: official }] : []),
    ...(companyPage ? [{ label: "LinkedIn company page", href: companyPage }] : []),
  ];
  return <div className="mt-3 space-y-2" aria-label={label + " public company links"}>
    {links.map(link => <a key={link.href} href={link.href} target="_blank" rel="noreferrer noopener"
      className="flex min-w-0 items-start gap-2 text-xs text-amber underline underline-offset-4 hover:text-white">
      <ArrowUpRight size={14} aria-hidden="true" className="mt-0.5 shrink-0" />
      <span className="min-w-0 break-all"><span className="font-semibold">{link.label}</span>: {link.href}</span>
    </a>)}


  </div>;
}

/** Company and competitor links are explicitly supported by research results.
 * This panel never invents company URLs or person-specific behavioral claims. */
export function CompetitiveLandscapePanel({
  company, landscape, compact = false, draftFor,
}: {
  company: string;
  landscape?: CompetitiveLandscape;
  compact?: boolean;
  /** Owner view only: shows an editable partnership DM for this person. */
  draftFor?: { name: string };
}) {
  const matches = landscape?.competitors ?? [];
  const employer = landscape?.company || company;
  if (!matches.length || !employer || /not provided|unknown/i.test(employer)) return null;
  return <section className={compact
    ? "space-y-3"
    : "mt-6 space-y-4 border border-line bg-panel p-4 sm:p-6"} aria-label="Competitive intelligence">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-amber"><Target size={15} /> Competitive intelligence</p>
        <h2 className="mt-2 font-display text-xl leading-snug text-white sm:text-2xl">Most companies think they know their competition.</h2>
        <p className="mt-2 text-sm leading-6 text-fg-muted">Few have mapped it. We start with the person's identified employer, then research up to three competing businesses from attributable public comparisons.</p>
      </div>
      <span className="shrink-0 rounded-sm border border-line px-2 py-1 font-mono text-[10px] uppercase text-fg-muted">
        {matches.length} source-linked competitors
      </span>
    </div>
    <div className="min-w-0 border border-line-strong bg-black/20 p-4">
      <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-amber"><Building2 size={13} /> Current company</p>
      <p className="mt-2 break-words text-lg font-semibold">{employer || "Not established"}</p>
      <CompanyUrls website={landscape?.companyWebsiteUrl} linkedIn={landscape?.companyLinkedInUrl}
        label={employer || "Current employer"} />
    </div>
    {matches.length ? <div className="grid gap-3 md:grid-cols-3">
      {matches.map((match, index) => <article key={match.evidenceUrl + match.name}
        className="min-w-0 border border-line-strong bg-black/20 p-4">
        <p className="font-mono text-[10px] uppercase tracking-wider text-amber">Competitor {String(index + 1).padStart(2, "0")}</p>
        <h3 className="mt-2 break-words text-lg font-semibold">{match.name}</h3>
        <CompanyUrls website={match.websiteUrl} linkedIn={match.linkedInUrl} label={match.name} />
        <p className="mt-3 text-xs leading-6 text-fg-muted">{match.rationale}</p>
        {safeLink(match.evidenceUrl) && <a className="mt-2 inline-flex items-start gap-1 break-all text-xs text-amber underline underline-offset-4"
          href={safeLink(match.evidenceUrl)!} target="_blank" rel="noopener noreferrer">
          Comparison evidence: {match.evidenceTitle || "Public source"} <ArrowUpRight size={13} className="shrink-0" aria-hidden="true" />
        </a>}
      </article>)}
    </div> : <p className="border-l-2 border-line-strong pl-4 text-sm leading-6 text-fg-muted" role="status">{landscape?.note || unavailable}</p>}
    
    
    {draftFor && <PartnershipDraft name={draftFor.name} company={employer} landscape={landscape} />}
    <p className="border-t border-line pt-3 text-xs leading-5 text-fg-dim">
      Company URLs are shown only when indexed public sources support them. Competitors are research candidates, not a verified rank by revenue or market share, and their evidence is separate from the person's Mindprint.
    </p>
  </section>;
}

function PartnershipDraft({ name, company, landscape }: { name: string; company: string; landscape?: CompetitiveLandscape }) {
  const generated = partnershipDM({ name, company }, landscape);
  const [draft, setDraft] = useState(generated);
  return <div className="min-w-0 border border-line-strong bg-black/20 p-4">
    <p className="font-mono text-[10px] uppercase tracking-wider text-amber">Partnership DM · review, personalize and copy</p>
    <p className="mt-2 text-xs leading-5 text-fg-muted">The draft names only the competitors above. It adds no results, clients or claims.</p>
    <textarea aria-label="Personalized partnership DM" className="mt-3 min-h-60 w-full whitespace-pre-wrap rounded-sm border border-line bg-black/30 p-3 text-sm leading-6 text-white" value={draft} onChange={(e) => setDraft(e.target.value)} />
    <div className="mt-2 flex flex-wrap gap-2">
      <button type="button" className="inline-flex min-h-9 items-center gap-2 rounded-sm border border-amber/60 px-3 text-xs font-semibold text-amber" onClick={async () => {
        try { await navigator.clipboard.writeText(draft); toast.success("Partnership DM copied."); } catch { toast.error("Copy failed. Select the text and copy it."); }
      }}><Copy size={14} /> Copy partnership DM</button>
      <button type="button" className="inline-flex min-h-9 items-center gap-2 rounded-sm border border-line px-3 text-xs text-fg-muted" onClick={() => setDraft(generated)}><RotateCcw size={14} /> Reset draft</button>
    </div>
  </div>;
}
