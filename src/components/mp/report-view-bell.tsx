import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, Check, Eye } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { listReportViewNotifications, markReportViewsRead } from "@/lib/mindprint/report-view-notifications.functions";

type Notice = Awaited<ReturnType<typeof listReportViewNotifications>>[number];

export function ReportViewBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notice[]>([]);
  const [loading, setLoading] = useState(false);
  const previousUnread = useRef<number | null>(null);
  const navigate = useNavigate();
  const refresh = useCallback(async () => {
    try {
      const results = await listReportViewNotifications();
      const unread = results.reduce((total, item) => total + item.unread, 0);
      if (previousUnread.current !== null && unread > previousUnread.current) {
        const mostRecent = results.find(item => item.unread > 0);
        if (mostRecent) toast.info("Shared report viewed", {
          description: mostRecent.subject + " · Someone opened your report link.",
        });
      }
      previousUnread.current = unread;
      setItems(results);
    } catch { /* Network errors never block the Mindprint header. */ }
  }, []);
  useEffect(() => {
    void refresh();
    const onVisible = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    const poll = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 30000);
    return () => { window.clearInterval(poll); document.removeEventListener("visibilitychange", onVisible); };
  }, [refresh]);
  const unread = items.reduce((total, item) => total + item.unread, 0);
  const read = async (item: Notice) => {
    setLoading(true);
    try {
      const answer = await markReportViewsRead({ data: { linkId: item.id } });
      if (answer.ok) {
        setItems(current => current.map(row => row.id === item.id ? { ...row, unread: 0 } : row));
        previousUnread.current = Math.max(0, (previousUnread.current ?? 0) - item.unread);
      } else toast.error("Could not mark report views as read.");
    } catch { toast.error("Could not update notification."); }
    finally { setLoading(false); }
  };
  return <div className="relative shrink-0">
    <button type="button" aria-label={unread ? unread + " unread shared report views" : "Report view notifications"}
      aria-expanded={open} onClick={() => { setOpen(v => !v); if (!open) void refresh(); }}
      className="ms-action relative flex min-h-10 min-w-10 items-center justify-center px-2">
      <Bell className="h-4 w-4" />
      {unread > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-[#e7aa75] px-1.5 text-[10px] font-semibold leading-5 text-black">{unread > 99 ? "99+" : unread}</span>}
    </button>
    {open && <div role="dialog" aria-label="Shared report view notifications"
      className="fixed left-3 right-3 top-[76px] z-[80] max-h-[70dvh] overflow-y-auto border border-[#a16b47] bg-[#101010] p-3 shadow-2xl sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[360px]">
      <div className="mb-3 flex items-center justify-between gap-2 border-b border-[#65422c] pb-2">
        <strong className="text-sm text-white">Report link activity</strong>
        <button type="button" onClick={() => setOpen(false)} className="text-xs text-white/70 underline">Close</button>
      </div>
      {!items.length && <p className="p-3 text-sm text-white/65">No shared report views yet. When someone opens a valid report link, you'll see it here.</p>}
      <div className="space-y-2">{items.map(item =>
        <div key={item.id} className="rounded-sm border border-[#493526] p-3 text-xs">
          <div className="flex items-center gap-2">
            <Eye className="h-4 w-4 text-[#d39a70]" />
            <strong className="min-w-0 flex-1 truncate text-white">{item.subject}</strong>
            {item.unread > 0 && <span className="rounded bg-[#d39a70] px-1.5 py-0.5 text-[10px] font-semibold text-black">{item.unread} new</span>}
          </div>
          <p className="mt-1 text-white/70">{item.viewCount} {item.viewCount === 1 ? "opening" : "openings"} · Last viewed {new Date(item.lastViewedAt).toLocaleString()}</p>
          <p className="mt-1 text-white/50">Anonymous link activity — not verified recipient identity</p>
          <div className="mt-2 flex gap-3">
            <button type="button" className="text-[#e7aa75] underline" onClick={() => { setOpen(false); void navigate({ to: "/reports/$id", params: { id: item.reportId } }); }}>Open report</button>
            {item.unread > 0 && <button type="button" disabled={loading} className="flex items-center gap-1 text-white/80 underline disabled:opacity-50" onClick={() => void read(item)}><Check className="h-3 w-3" />Mark read</button>}
          </div>
        </div>)}</div>
    </div>}
  </div>;
}
