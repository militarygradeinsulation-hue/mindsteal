import { createServerFn } from "@tanstack/react-start";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { getGateUser } from "../gate.server";
import { asState, findShare, ownerFromShareToken, shares } from "./report-share-policy";
import { recordReportView, unseenReportViews, removeSelfMarkedView } from "./report-view-events";

const sessionPattern = /^[a-zA-Z0-9_-]{16,96}$/;

export const registerSharedReportView = createServerFn({ method: "POST" })
  .inputValidator((raw: { token: string; visitorSession: string }) => z.object({
    token: z.string().min(45).max(340),
    visitorSession: z.string().regex(sessionPattern),
  }).parse(raw))
  .handler(async ({ data }) => {
    const owner = ownerFromShareToken(data.token);
    if (!owner) return { recorded: false };
    // A sender opening their own link from the unlocked workspace is not a recipient.
    if ((await getGateUser()) === owner) return { recorded: false };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin.from("mindprint_vault")
      .select("state").eq("id", owner).maybeSingle();
    if (error || !row?.state) return { recorded: false };
    const state = asState(row.state);
    const match = state ? findShare(state, data.token) : null;
    if (!state || !match) return { recorded: false };
    const viewerKey = createHash("sha256").update(data.token + ":" + data.visitorSession).digest("hex").slice(0, 24);
    const now = new Date().toISOString();
    const update = recordReportView(match.share, viewerKey, now, "view_" + randomBytes(10).toString("hex"));
    if (!update.recorded) return { recorded: false };
    const next = { ...state, shares: shares(state).map(s => s.id === match.share.id ? update.share : s) };
    const { error: saveError } = await supabaseAdmin.from("mindprint_vault")
      .update({ state: next as never, updated_at: now }).eq("id", owner);
    return { recorded: !saveError };
  });

export const listReportViewNotifications = createServerFn({ method: "GET" }).handler(async () => {
  const owner = await getGateUser();
  if (!owner) return [];
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.from("mindprint_vault")
    .select("state").eq("id", owner).maybeSingle();
  if (error) throw new Error("Could not load report view notifications.");
  const state = asState(data?.state);
  if (!state) return [];
  return shares(state).filter(s => (s.viewCount ?? 0) > 0).map(s => ({
    id: s.id, reportId: s.reportId, mindprintId: s.mindprintId,
    subject: state.mindprints.find(p => p.id === s.mindprintId)?.subject.name ?? "Shared report",
    viewCount: s.viewCount ?? 0, unread: unseenReportViews(s),
    lastViewedAt: s.lastViewedAt ?? s.createdAt,
    expiresAt: s.expiresAt,
  })).sort((a, b) => b.lastViewedAt.localeCompare(a.lastViewedAt)).slice(0, 40);
});

export const markReportViewsRead = createServerFn({ method: "POST" })
  .inputValidator((raw: { linkId: string }) => z.object({ linkId: z.string().min(1).max(140) }).parse(raw))
  .handler(async ({ data }) => {
    const owner = await getGateUser();
    if (!owner) return { ok: false };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin.from("mindprint_vault")
      .select("state").eq("id", owner).maybeSingle();
    if (error || !row?.state) return { ok: false };
    const state = asState(row.state);
    if (!state) return { ok: false };
    const share = shares(state).find(s => s.id === data.linkId);
    if (!share) return { ok: false };
    const now = new Date().toISOString();
    const next = { ...state, shares: shares(state).map(s => s.id === data.linkId ? { ...s, viewedReadAt: now } : s) };
    const { error: updateError } = await supabaseAdmin.from("mindprint_vault")
      .update({ state: next as never, updated_at: now }).eq("id", owner);
    return { ok: !updateError };
  });

export const suppressSharedReportOwnView = createServerFn({ method: "POST" })
  .inputValidator((raw: { token: string; visitorSession: string }) => z.object({
    token: z.string().min(45).max(340), visitorSession: z.string().regex(sessionPattern),
  }).parse(raw))
  .handler(async ({ data }) => {
    const owner = ownerFromShareToken(data.token);
    if (!owner) return { ok: false };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin.from("mindprint_vault").select("state").eq("id", owner).maybeSingle();
    if (error || !row?.state) return { ok: false };
    const state = asState(row.state);
    const match = state ? findShare(state, data.token) : null;
    if (!state || !match) return { ok: false };
    const viewerKey = createHash("sha256").update(data.token + ":" + data.visitorSession).digest("hex").slice(0, 24);
    const corrected = removeSelfMarkedView(match.share, viewerKey);
    if (corrected === match.share) return { ok: true };
    const next = { ...state, shares: shares(state).map(s => s.id === match.share.id ? corrected : s) };
    const { error: saveError } = await supabaseAdmin.from("mindprint_vault").update({ state: next as never, updated_at: new Date().toISOString() }).eq("id", owner);
    return { ok: !saveError };
  });
