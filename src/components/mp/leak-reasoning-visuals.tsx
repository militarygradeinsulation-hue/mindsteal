import { Network, FileText, UserRound, Building2, Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { LeakReasoningItem } from "@/lib/mindprint/leak-reasoning";
import { issueDisplayTitle, leakEntities } from "@/lib/mindprint/leak-intelligence";

/** An evidence-scoped adjacency view: solid record membership, dashed terminology leads. */
export function LeakReasoningVisuals({ items, selectedId, onSelect }: {
  items: LeakReasoningItem[]; selectedId: string | null; onSelect: (id: string) => void;
}) {
  const selected = items.find(item => item.id === selectedId) ?? null;
  return <section className="space-y-3" aria-label="Interactive Leak Reasoning visual intelligence">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h4 className="flex items-center gap-2 text-base font-semibold"><Network className="size-4 text-primary"/>Person + company connection map</h4>
      <span className="text-xs text-muted-foreground" role="status">{items.length} records in this view</span>
    </div>
    {!selected ? <p className="border-l-2 border-line pl-3 text-sm text-muted-foreground">No connections in this filter. No person or company links are inferred for missing records.</p> : <>
      <div className="grid min-w-0 gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1fr)]" aria-label="Selected issue connections">
        <div className="min-w-0 space-y-2 py-3">
          <Building2 className="size-5 text-primary"/><p className="text-xs text-muted-foreground">Company / attached record</p>
          <p className="break-words text-sm font-semibold">{selected.company || "Company not recorded"}</p>
          <p className="break-words text-xs text-muted-foreground">{selected.reportName}</p>
          <div className="h-px bg-border"/><p className="text-xs">Solid connection: issue appears in this report</p>
        </div>
        <div className="min-w-0 border-x border-line px-3 py-3">
          <p className="mb-3 text-xs text-muted-foreground">Report records · {items.length}</p>
          <div className="grid max-h-56 grid-cols-4 gap-2 overflow-y-auto sm:grid-cols-6" aria-label="Issue graph nodes">
            {items.map((item, index) => <Button key={item.id} variant="secondary" size="icon" title={issueDisplayTitle(item)}
              aria-label={"Focus issue " + (index + 1) + ": " + issueDisplayTitle(item)} aria-pressed={selectedId === item.id}
              onClick={() => onSelect(item.id)} className={"h-10 w-full border font-mono " + (selectedId === item.id ? "border-primary bg-primary/10 text-primary" : "border-line")}>
              {index + 1}
            </Button>)}
          </div>
          <p className="mt-3 break-words text-sm font-semibold">{issueDisplayTitle(selected)}</p>
          <p className="mt-2 text-xs text-muted-foreground">{selected.pageReferences.length ? "Pages " + selected.pageReferences.join(", ") : "Page references unavailable"}</p>
        </div>
        <div className="min-w-0 space-y-2 py-3">
          <UserRound className="size-5 text-primary"/><p className="text-xs text-muted-foreground">Person / saved professional evidence</p>
          <p className="break-words text-sm font-semibold">{selected.personName}</p>
          <p className="text-xs">{selected.evidence.length} cited passages</p>
          <div className="border-t border-dashed border-line-strong"/>
          <p className="text-xs text-muted-foreground">Dashed connection: {selected.evidence.length ? "shared wording only; causal link unverified" : "no attributable overlap found"}</p>
          <p className="text-xs text-muted-foreground">{selected.verificationGaps.length} missing verification links</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3" aria-label="Shared entities and terms">
        <Link2 className="size-4 shrink-0 text-primary"/>
        <span className="text-xs text-muted-foreground">Literal shared terms:</span>
        {leakEntities(selected).length ? leakEntities(selected).map(term => <span key={term} className="border-b border-line-strong px-1 py-1 text-xs">{term}</span>) : <span className="text-xs text-muted-foreground">None in saved evidence. No shared entities established.</span>}
      </div>
      <p className="flex gap-2 text-xs text-muted-foreground"><FileText className="size-4 shrink-0"/>Shared terms are not verified shared entities, responsibility, or causation.</p>
    </>}
  </section>;
}
