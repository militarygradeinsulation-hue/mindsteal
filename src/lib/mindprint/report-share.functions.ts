import { createServerFn } from "@tanstack/react-start";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { getGateUser } from "../gate.server";
import { asState, shares, findShare, makeReportShareToken, ownerFromShareToken, publicSharePerson, makeBrainGrant, addMissingShareReport, MISSING_INTEL_REPORT, type ShareSnapshot, type ReportShare } from "./report-share-policy";
import { reportFormat } from "./reports";
import { homepageShowcaseFallback, type HomepageShowcaseCard } from "./homepage-showcase";
const safeId = z.string().min(1).max(140);
const shareSnapshot = z.object({ owner: z.string().min(1).max(120), report: z.object({ id: safeId, mindprintId: safeId, format: z.literal("intel"), version: z.number().int().nonnegative(), createdAt: z.string(), updatedAt: z.string().optional(), overall: z.number(), evidenceCount: z.number().int().nonnegative() }), person: z.object({ id: safeId, demo: z.literal(false), subject: z.object({ name: z.string().min(1), role: z.string(), company: z.string(), headline: z.string() }).passthrough(), sources: z.array(z.object({ id: safeId, type: z.string(), name: z.string(), date: z.string(), text: z.string(), observationType: z.string(), reliability: z.number() }).passthrough()), evidence: z.array(z.object({ id: safeId, sourceId: safeId, rawExcerpt: z.string(), signals: z.array(z.string()) }).passthrough()), createdAt: z.string(), updatedAt: z.string(), tags: z.array(z.string()), snapshots: z.array(z.unknown()) }).passthrough() });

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
  .inputValidator((d: { reportId: string; days?: number; snapshot?: ShareSnapshot; purpose?: "brain-code"; subjectConsent?: boolean }) => {
    if (d.snapshot && JSON.stringify(d.snapshot).length > 4_000_000) throw new Error("This report exceeds the share upload limit.");
    return {
      reportId: safeId.parse(d.reportId),
      purpose: z.literal("brain-code").optional().parse(d.purpose),
      subjectConsent: d.subjectConsent === true,
      days: z.number().int().min(1).max(30).default(7).parse(d.days ?? 7),
      snapshot: d.snapshot ? shareSnapshot.parse(d.snapshot) as unknown as ShareSnapshot : undefined,
    };
  })
  .handler(async ({ data }) => {
    const owner = await getGateUser();
    if (!owner) throw new Error("Unlock Mindprint to share a report.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin.from("mindprint_vault")
      .select("state,updated_at").eq("id", owner).maybeSingle();
    if (error || !row) throw new Error("Save the report to your workspace before sharing it.");
    const current = asState(row.state);
    if (!current) throw new Error("Your workspace needs to finish saving before sharing.");
    const state = addMissingShareReport(current, owner, data.reportId, data.snapshot);
    const report = state.reports.find(r => r.id === data.reportId && reportFormat(r) === "intel");
    const mp = state.mindprints.find(p => p.id === report?.mindprintId && !p.demo);
    if (!report || !mp) throw new Error(MISSING_INTEL_REPORT);
    if (data.purpose === "brain-code" && !data.subjectConsent) throw new Error("Explicit permission from the person is required to share a Brain Code.");
    const brainGrant=data.purpose==="brain-code"?makeBrainGrant(mp):undefined;
    if(brainGrant&&!brainGrant.sources.length)throw new Error("No verified public professional sources are available to share.");
    const now = new Date();
    const share: ReportShare = {
      id: "intelshare_" + randomBytes(12).toString("hex"),
      token: makeReportShareToken(owner), reportId: report.id, mindprintId: mp.id,
      purpose: data.purpose,
      brainGrant,
      createdAt: now.toISOString(), updatedAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + data.days * 86400000).toISOString(),
    };
    // Vault format is preserved; no shared record is reachable through public
    // database roles. Server checks owner session for every create/revoke.
    const next = { ...state, shares: [...(state.shares ?? []), share].slice(-150) };
    const { data: saved, error: saveError } = await supabaseAdmin.from("mindprint_vault")
      .update({ state: next as never, updated_at: now.toISOString() })
      .eq("id", owner).eq("updated_at", row.updated_at).select("id").maybeSingle();
    if (saveError) throw new Error("Could not create the share link.");
    if (!saved) throw new Error("The workspace changed while sharing. Please tap Share again.");
    return share;
  });

/** Rehydrate historical share links from the owner's authoritative cloud vault.
 * A stale device must never prevent the owner from copying an existing link. */
export const listIntelReportLinks = createServerFn({ method: "POST" })
  .inputValidator((d: { reportId: string; purpose?: "brain-code" }) => ({
    reportId: safeId.parse(d.reportId),
    purpose: z.literal("brain-code").optional().parse(d.purpose),
  }))
  .handler(async ({ data }) => {
    const owner = await getGateUser();
    if (!owner) throw new Error("Unlock Mindprint to view your report links.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin.from("mindprint_vault")
      .select("state").eq("id", owner).maybeSingle();
    if (error || !row?.state) return [];
    const state = asState(row.state);
    if (!state) return [];
    const report = state.reports.find(r => r.id === data.reportId && reportFormat(r) === "intel");
    if (!report) return [];
    return shares(state).filter(s => s.reportId === report.id && s.mindprintId === report.mindprintId && s.purpose === data.purpose)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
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

/**
 * Public homepage cards are permanently pinned to their public example routes.
 * Do not look up owner vault records or make photo/search API requests here:
 * historical shared report tokens can be revoked, deleted, or unavailable, and
 * their status must never change the homepage's four stable destinations.
 * Legacy /shared-intel links still resolve their approved vault report through
 * readSharedIntelReport and have a curated redirect if it is missing.
 */
export const getHomepageMindprintShowcase = createServerFn({ method: "GET" })
  .handler(async (): Promise<HomepageShowcaseCard[]> => homepageShowcaseFallback());
