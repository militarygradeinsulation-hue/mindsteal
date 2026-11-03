import { createServerFn } from "@tanstack/react-start";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { getGateUser } from "../gate.server";
import type { AppState, Mindprint, ReportVersion } from "./types";
import { reportFormat } from "./reports";

const tokenPattern = /^[A-Za-z0-9_-]{2,220}\.[A-Za-z0-9_-]{43}$/;
const safeId = z.string().min(1).max(140);
export type ReportShare = {
  id: string; token: string; reportId: string; mindprintId: string;
  createdAt: string; updatedAt: string; expiresAt: string; revokedAt?: string;
};
export function makeReportShareToken(owner: string): string {
  return Buffer.from(owner).toString("base64url") + "." + randomBytes(32).toString("base64url");
}
export function ownerFromShareToken(token: string): string | null {
  if (!tokenPattern.test(token)) return null;
  try {
    const owner = Buffer.from(token.split(".")[0], "base64url").toString("utf8");
    return owner && owner.length <= 120 && Array.from(owner).every(c => c.charCodeAt(0) >= 32) ? owner : null;
  } catch { return null; }
}
const active = (s: ReportShare) => !s.revokedAt && Date.parse(s.expiresAt) > Date.now();
const asState = (raw: unknown): AppState | null =>
  raw && typeof raw === "object" && !Array.isArray(raw) && "reports" in raw && "mindprints" in raw
    ? raw as AppState : null;
const shares = (state: AppState): ReportShare[] => Array.isArray(state.shares)
  ? state.shares.filter((s): s is ReportShare => typeof s?.token === "string" && "reportId" in s &&
    typeof s.reportId === "string" && "expiresAt" in s && typeof s.expiresAt === "string") as ReportShare[]
  : [];

export function findShare(state: AppState, token: string): { share: ReportShare; report: ReportVersion; person: Mindprint } | null {
  if (!ownerFromShareToken(token)) return null;
  const share = shares(state).find(s => s.token === token);
  if (!share || !active(share)) return null;
  const report = state.reports.find(r => r.id === share.reportId && r.mindprintId === share.mindprintId);
  const person = state.mindprints.find(p => p.id === share.mindprintId && !p.demo);
  if (!report || reportFormat(report) !== "intel" || !person) return null;
  return { share, report, person };
}

/** Public shares do NOT return owner settings, private notes, workspaces, chat,
 * unrelated people, or internal decision cases. Meeting notes are not exported. */
export function publicSharePerson(person: Mindprint): Mindprint {
  const sourceIds = new Set(person.sources
    .filter(s => s.type !== "meeting_notes" && s.type !== "meeting_transcript")
    .map(s => s.id));
  return {
    ...person,
    aboutMe: undefined,
    assignee: undefined,
    folder: undefined,
    tags: [],
    favorite: false,
    pinned: false,
    crmStatus: "not_synced",
    stakeholderRole: "Unassigned",
    stakeholderRoleSource: undefined,
    decisionCases: [],
    sources: person.sources.filter(s => sourceIds.has(s.id)),
    evidence: person.evidence.filter(e => sourceIds.has(e.sourceId)),
    snapshots: [],
  };
}

/** Server-only lookup. An anonymous visitor presents a 256-bit capability
 * token, not a Mindprint ID or gate cookie. No other vault fields are returned. */
export const readSharedIntelReport = createServerFn({ method: "POST" })
  .inputValidator((d: { token: string }) => ({ token: z.string().max(340).parse(d.token) }))
  .handler(async ({ data }) => {
    const owner = ownerFromShareToken(data.token);
    if (!owner) return null;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin.from("mindprint_vault")
      .select("state").eq("id", owner).maybeSingle();
    if (error || !row?.state) return null;
    const state = asState(row.state);
    const found = state ? findShare(state, data.token) : null;
    if (!found) return null;
    return { report: found.report, mp: publicSharePerson(found.person) };
  });

export const createIntelReportLink = createServerFn({ method: "POST" })
  .inputValidator((d: { reportId: string; days?: number }) => ({
    reportId: safeId.parse(d.reportId),
    days: z.number().int().min(1).max(30).default(7).parse(d.days ?? 7),
  }))
  .handler(async ({ data }) => {
    const owner = await getGateUser();
    if (!owner) throw new Error("Unlock Mindprint to share a report.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin.from("mindprint_vault")
      .select("state,updated_at").eq("id", owner).maybeSingle();
    if (error || !row) throw new Error("Save the report to your workspace before sharing it.");
    const state = asState(row.state);
    if (!state) throw new Error("Your workspace needs to finish saving before sharing.");
    const report = state.reports.find(r => r.id === data.reportId && reportFormat(r) === "intel");
    const mp = state.mindprints.find(p => p.id === report?.mindprintId && !p.demo);
    if (!report || !mp) throw new Error("Only saved Intel Reports can be shared.");
    const now = new Date();
    const share: ReportShare = {
      id: "intelshare_" + randomBytes(12).toString("hex"),
      token: makeReportShareToken(owner), reportId: report.id, mindprintId: mp.id,
      createdAt: now.toISOString(), updatedAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + data.days * 86400000).toISOString(),
    };
    // Vault format is preserved; no shared record is reachable through public
    // database roles. Server checks owner session for every create/revoke.
    const next = { ...state, shares: [...(state.shares ?? []), share].slice(-150) };
    const { error: saveError } = await supabaseAdmin.from("mindprint_vault")
      .update({ state: next as never, updated_at: now.toISOString() })
      .eq("id", owner);
    if (saveError) throw new Error("Could not create the share link.");
    return share;
  });

export const revokeIntelReportLink = createServerFn({ method: "POST" })
  .inputValidator((d: { id: string }) => ({ id: safeId.parse(d.id) }))
  .handler(async ({ data }) => {
    const owner = await getGateUser();
    if (!owner) throw new Error("Unlock Mindprint to manage report links.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin.from("mindprint_vault")
      .select("state").eq("id", owner).maybeSingle();
    if (error || !row?.state) throw new Error("Workspace unavailable.");
    const state = asState(row.state);
    if (!state) throw new Error("Workspace unavailable.");
    const share = shares(state).find(s => s.id === data.id);
    if (!share) return { ok: false };
    const at = new Date().toISOString();
    const next = { ...state, shares: state.shares.map(s =>
      "id" in s && s.id === data.id ? { ...s, revokedAt: at, updatedAt: at } : s) };
    const { error: saveError } = await supabaseAdmin.from("mindprint_vault")
      .update({ state: next as never, updated_at: at }).eq("id", owner);
    if (saveError) throw new Error("Could not revoke the link.");
    return { ok: true };
  });
