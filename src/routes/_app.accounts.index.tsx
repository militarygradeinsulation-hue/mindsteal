import { createFileRoute, Link } from "@tanstack/react-router";
import { Building2 } from "lucide-react";
import { ConfidenceBadge, PageHeader, useAllModels } from "@/components/mp/kit";

export const Route = createFileRoute("/_app/accounts/")({
  head: () => ({
    meta: [
      { title: "Accounts — MINDPRINT" },
      { name: "description", content: "Company-level stakeholder intelligence built from multiple Mindprints." },
      { property: "og:title", content: "MINDPRINT Account Intelligence" },
      { property: "og:description", content: "Stakeholder maps and meeting plans across a company." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Accounts,
});

function Accounts() {
  const all = useAllModels();
  const companies = Array.from(new Set(all.map((x) => x.mp.subject.company)));
  return (
    <div>
      <PageHeader eyebrow="Account Intelligence" title="Accounts" description="Companies roll up every Mindprint linked to them." />
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {companies.map((c) => {
          const people = all.filter((x) => x.mp.subject.company === c);
          const avg = Math.round(people.reduce((s, x) => s + x.m.overall.score, 0) / people.length);
          return (
            <Link key={c} to="/accounts/$name" params={{ name: c }} className="rounded-md border border-line bg-panel/80 p-5 hover:border-amber/40">
              <div className="flex items-center gap-3"><Building2 className="h-5 w-5 text-amber" strokeWidth={1.5} /><div className="font-medium">{c}</div></div>
              <div className="mt-3 flex items-center gap-2 text-xs text-fg-dim">{people.length} stakeholder(s) · <ConfidenceBadge score={avg} /></div>
              <div className="mt-3 text-sm text-fg-muted">{people.map((p) => p.mp.subject.name).join(", ")}</div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
