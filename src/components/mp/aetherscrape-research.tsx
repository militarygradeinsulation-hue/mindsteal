import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Microscope, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { btnGhost } from "./kit";
import { aetherScrapeWidgetFrame, AETHERSCRAPE_WIDGET_BASE } from "@/lib/mindprint/aetherscrape-widget";

/**
 * Owner-provided AetherScrape widget. This is a MANUAL research companion,
 * not a source provider until a public authenticated JSON API is supplied.
 */
export function AetherScrapeResearch({ personName, mindprintId, onResearch, researching = false }: {
  personName: string;
  mindprintId: string;
  onResearch: () => Promise<void>;
  researching?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const frame = useMemo(() => aetherScrapeWidgetFrame(personName), [personName]);
  return <>
    <button type="button" className={btnGhost} disabled={researching} onClick={() => void onResearch()}
      aria-label={"Research " + personName + " with AetherScrape"}>
      {researching ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <Microscope className="h-4 w-4 shrink-0" />}
      {researching ? "Researching public sources…" : "AetherScrape Research"}
    </button>
    <button type="button" className="text-xs text-amber underline" onClick={() => setOpen(true)}>Open external AetherScrape widget</button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="flex h-[min(95vh,850px)] w-[calc(100vw-1rem)] max-w-[1050px] flex-col overflow-hidden border border-line bg-background p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle>AetherScrape Research · {personName}</DialogTitle>
          <DialogDescription>
            The main AetherScrape Research button runs Mindprint’s integrated public research and saves attributable evidence. This optional external widget runs separately in a restricted frame and cannot automatically import evidence.
          </DialogDescription>
        </DialogHeader>
        {open && <iframe
          title={"AetherScrape research widget for " + personName}
          sandbox="allow-scripts allow-forms allow-popups allow-modals"
          referrerPolicy="no-referrer"
          srcDoc={frame}
          className="min-h-0 w-full flex-1 border border-line bg-black"
        />}
        <div className="flex flex-wrap items-center gap-3 text-xs text-fg-muted">
          <span>If the widget requests Google AI Studio sign-in, its preview URL is not yet publicly published.</span>
          <a href={AETHERSCRAPE_WIDGET_BASE} target="_blank" rel="noopener noreferrer" className="font-medium text-amber underline">
            Open AetherScrape in a new tab
          </a>
          <Link to="/scan" search={{ existing: mindprintId }} onClick={() => setOpen(false)}
            className="font-medium text-amber underline">Add verified findings to this Mindprint</Link>
        </div>
      </DialogContent>
    </Dialog>
  </>;
}
