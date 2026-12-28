import { useEffect, useRef } from "react";
import { useCloudSyncStatus } from "@/lib/mindprint/store";
import { runCogBatch } from "@/lib/mindprint/cog-maintenance-client";

/** Automatic on the authenticated app, not a public or unattended server cron.
 * Wait for confirmed cloud synchronization before every small batch. */
export function CogMaintenanceRunner() {
  const cloud = useCloudSyncStatus();
  const phase = useRef(cloud.phase); phase.current = cloud.phase;
  useEffect(() => {
    const step = () => { if (phase.current === "saved" && document.visibilityState === "visible") runCogBatch(3); };
    const timer = window.setInterval(step, 8000);
    document.addEventListener("visibilitychange", step);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", step); };
  }, []);
  return null;
}
