import { createServerFn } from "@tanstack/react-start";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { getGateUser } from "../gate.server";
import { asState, shares, findShare, makeReportShareToken, ownerFromShareToken, publicSharePerson, type ReportShare } from "./report-share-policy";
import { reportFormat } from "./reports";
import { HOMEPAGE_SHOWCASE, homepageShowcaseUrl, homepagePortraitUrl, verifiedExamplePortraitSources, homepageShowcaseFallback, type HomepageShowcaseCard } from "./homepage-showcase";
import { fetchLinkedInPhoto } from "./photo.functions";
const safeId = z.string().min(1).max(140);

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

/** Rehydrate historical share links from the owner's authoritative cloud vault.
 * A stale device must never prevent the owner from copying an existing link. */
export const listIntelReportLinks = createServerFn({ method: "POST" })
  .inputValidator((d: { reportId: string }) => ({
    reportId: safeId.parse(d.reportId),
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
    return shares(state).filter(s => s.reportId === report.id && s.mindprintId === report.mindprintId)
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

// A bounded server-side cache avoids re-fetching LinkedIn metadata for every
// visitor when a legacy Mindprint has no saved portrait.
const showcasePortraitCache = new Map<string, { url: string; until: number }>();
async function resolveShowcasePortrait(linkedinUrl: string | undefined): Promise<string> {
  if (!linkedinUrl) return "";
  const now = Date.now();
  const cached = showcasePortraitCache.get(linkedinUrl);
  if (cached && cached.until > now) return cached.url;
  const photoUrl = homepagePortraitUrl(await fetchLinkedInPhoto(linkedinUrl).catch(() => null));
  if (showcasePortraitCache.size >= 100) showcasePortraitCache.delete(showcasePortraitCache.keys().next().value!);
  showcasePortraitCache.set(linkedinUrl, { url: photoUrl, until: now + (photoUrl ? 24 : 1) * 60 * 60 * 1000 });
  return photoUrl;
}

/** Only owner-approved public showcase reports are summarized here.
 * When a report cannot be verified, display the corresponding public editorial
 * example rather than a nameless tile or a link to an unavailable private report.
 * Never attach a public figure's identity to a mismatched shared-report subject. */
export const getHomepageMindprintShowcase = createServerFn({ method: "GET" }).handler(async (): Promise<HomepageShowcaseCard[]> => {
  const fallbackCards = homepageShowcaseFallback();
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    return await Promise.all(HOMEPAGE_SHOWCASE.map(async (item, index): Promise<HomepageShowcaseCard> => {
      const fallback = fallbackCards[index];
      const owner = ownerFromShareToken(item.token);
      if (!owner) return fallback;
      try {
        const { data: row, error } = await supabaseAdmin.from("mindprint_vault")
          .select("state").eq("id", owner).maybeSingle();
        if (error || !row?.state) return fallback;
        const state = asState(row.state);
        const match = state && findShare(state, item.token);
        if (!match) return fallback;
        const subject = publicSharePerson(match.person).subject;
        const knownPhotos = verifiedExamplePortraitSources(subject.name, subject.company, subject.headline, subject.linkedinUrl, item.id);
        // A named curated slot must match its exact public identity. Otherwise
        // keep the verified editorial card, not a misleading name or portrait.
        if (!knownPhotos.length) return fallback;
        const savedPhoto = homepagePortraitUrl(subject.photoUrl);
        const discoveredPhoto = savedPhoto ? "" : await resolveShowcasePortrait(subject.linkedinUrl);
        const photos = [...new Set([savedPhoto, ...knownPhotos, discoveredPhoto].filter(Boolean))];
        return {
          ...fallback,
          url: homepageShowcaseUrl(item.token),
          name: fallback.name,
          headline: [subject.role, subject.company].filter(Boolean).join(" · ").slice(0, 180) || fallback.headline,
          photoUrl: photos[0] || fallback.photoUrl,
          fallbackPhotoUrl: photos[1] || fallback.fallbackPhotoUrl,
          portraitSources: photos.length ? photos : fallback.portraitSources,
          isSharedReport: true,
        };
      } catch {
        return fallback;
      }
    }));
  } catch {
    return fallbackCards;
  }
});
