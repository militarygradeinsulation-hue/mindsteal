import { useRef, useState } from "react";
import { toast } from "sonner";
import { audit, setState, uid } from "./store";
import { regenerateReport } from "./reports";

export function useReportRegeneration() {
  const lock = useRef(false);
  const [regenerating, setRegenerating] = useState<string | null>(null);
  const regenerate = async (id: string): Promise<boolean> => {
    if (lock.current) return false;
    lock.current = true;
    setRegenerating(id);
    try {
      // Let the pending button paint before rebuilding the saved evidence.
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      setState((state) => regenerateReport(state, id, new Date().toISOString(), uid("snap")));
      audit("Regenerated saved report", id);
      toast.success("Report regenerated", { description: "Rebuilt from saved evidence. Your existing report link still works." });
      return true;
    } catch (error) {
      toast.error("Could not regenerate report", { description: error instanceof Error ? error.message : "Please try again." });
      return false;
    } finally {
      lock.current = false;
      setRegenerating(null);
    }
  };
  return { regenerating, regenerate };
}
