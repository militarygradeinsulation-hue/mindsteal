import { createFileRoute, Link } from "@tanstack/react-router";
import { ConfidenceBadge, Empty, Initials, PageHeader, Panel, btnGhost, useAllModels } from "@/components/mp/kit";
import { bridgeStrategy, meetingBrief } from "@/lib/mindprint/generators";

export const Route = createFileRoute("/_app/accounts/$name")({
  head: ({ params }) => ({
    meta: [
      { title: `${params.name} — Account Intelligence — MINDPRINT` },
      { name: "description", content: `Stakeholder map and meeting plan for ${params.name}.` },
      { property: "og:title", content: `${params.name} account intelligence` },
      { property: "og:description", content: "Stakeholder communication differences and a meeting plan." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Account,
});

const ROLES = ["Economic", "Technical", "Operator / User", "Champion", "Skeptic / Blocker", "Unassigned"] as const;

function Account() {
  const { name } = Route.useParams();
  const all = useAllModels();
  const people = all.filter((x) => x.mp.subject.company === name);
  if (!people.length) return <Empty title="Account not found"><Link to="/accounts" className="text-amber underline">All accounts</Link></Empty>;
  return (
    <div>
      <PageHeader eyebrow="Account Intelligence" title={name} description="Stakeholder roles come only from you or your CRM. MINDPRINT does not infer hidden authority or job power from communication style." actions={<Link to="/scan" className={btnGhost}>Add stakeholder</Link>} />
      <Panel title="Stakeholder map">
        <div className="grid gap-3 md:grid-cols-3">
          {ROLES.map((r) => {
            const ps = people.filter((p) => p.mp.stakeholderRole === r);
            return (
              <div key={r} className="rounded-sm border border-line p-3">
                <div className="eyebrow mb-2">{r}</div>
                {ps.map(({ mp, m }) => (
                  <Link key={mp.id} to="/mindprints/$id" params={{ id: mp.id }} className="mb-2 flex items-center gap-2 rounded-sm p-1 hover:bg-amber/5">
                    <Initials name={mp.subject.name} /><div className="min-w-0 flex-1"><div className="truncate text-sm">{mp.subject.name}</div><div className="truncate text-xs text-fg-dim">{mp.subject.role}</div></div><ConfidenceBadge score={m.overall.score} compact />
                  </Link>
                ))}
                {!ps.length && <div className="text-xs text-fg-dim">—</div>}
                {ps.some((p) => p.mp.stakeholderRoleSource) && <div className="mt-1 font-mono text-[10px] text-fg-dim">Assigned by {ps[0].mp.stakeholderRoleSource === "crm" ? "CRM" : "user"}</div>}
              </div>
            );
          })}
        </div>
      </Panel>
      <Panel title="Communication differences" className="mt-6">
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="eyebrow text-left"><th className="pb-2 font-normal">Stakeholder</th>{people[0].m.spectrum.map((s) => <th key={s.key} className="pb-2 font-normal">{s.left}/{s.right}</th>)}</tr></thead>
          <tbody>{people.map(({ mp, m }) => <tr key={mp.id} className="border-t border-line"><td className="py-2">{mp.subject.name}</td>{m.spectrum.map((s) => <td key={s.key} className="py-2 font-mono text-xs">{s.position < 45 ? s.left : s.position > 55 ? s.right : "—"}</td>)}</tr>)}</tbody>
        </table></div>
        {people.length >= 2 && <ul className="mt-4 space-y-1 text-sm text-fg-muted">{bridgeStrategy(people[0], people[1]).map((b) => <li key={b}>› {b}</li>)}</ul>}
      </Panel>
      <Panel title="Meeting plan" className="mt-6">
        <ol className="space-y-3 text-sm">
          {people.map(({ mp, m }, i) => { const b = meetingBrief(m, mp, ""); return (
            <li key={mp.id} className="flex gap-3"><span className="font-mono text-amber">{i + 1}</span><div><span className="font-medium">{mp.subject.name}</span> ({mp.stakeholderRole}) — lead with {b.leadWith[0].toLowerCase()} Bring: {b.proof.join(", ") || "specific evidence"}.</div></li>
          ); })}
        </ol>
      </Panel>
    </div>
  );
}
