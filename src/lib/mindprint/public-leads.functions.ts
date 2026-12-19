import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getGateUser } from "../gate.server";

const leadStatus = z.enum(["new","reviewing","contacted","closed"]);

export type PublicLeadRow = {
  id: string;
  created_at: string;
  updated_at: string;
  status: "new"|"reviewing"|"contacted"|"closed";
  full_name: string;
  email: string;
  company: string | null;
  phone: string | null;
  linkedin_url: string | null;
  input_mode: "url"|"paste";
  profile_text: string | null;
  scan_status: "submitted"|"completed"|"limited"|"failed";
  scan_preview: { name?: string; role?: string; company?: string; sourceCount?: number; analyzedWords?: number; coverage?: string; nextStep?: string } | null;
  source_count: number | null;
  notes: string | null;
};

export const listPublicLeads = createServerFn({ method: "GET" }).handler(async () => {
  if ((await getGateUser()) !== "owner") throw new Error("Unauthorized");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.from("mindprint_public_leads")
    .select("id,created_at,updated_at,status,full_name,email,company,phone,linkedin_url,input_mode,profile_text,scan_status,scan_preview,source_count,notes")
    .order("created_at", { ascending: false }).limit(250);
  if (error) throw error;
  return (data ?? []) as PublicLeadRow[];
});

export const updatePublicLeadStatus = createServerFn({ method: "POST" })
  .inputValidator((input: { id: string; status: string }) => z.object({ id: z.string().uuid(), status: leadStatus }).parse(input))
  .handler(async ({ data }) => {
    if ((await getGateUser()) !== "owner") throw new Error("Unauthorized");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("mindprint_public_leads")
      .update({ status: data.status, updated_at: new Date().toISOString() }).eq("id", data.id);
    if (error) throw error;
    return { ok: true };
  });

export const deletePublicLead = createServerFn({ method: "POST" })
  .inputValidator((input: { id: string }) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    if ((await getGateUser()) !== "owner") throw new Error("Unauthorized");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("mindprint_public_leads").delete().eq("id", data.id);
    if (error) throw error;
    return { ok: true };
  });

type EventRow = { created_at: string; visitor: string; session: string; event: string; path: string; label: string; referrer_host: string; campaign: string; country: string; device: string };
export type InterestVisitor = {
  visitor: string; firstSeen: string; lastSeen: string; sessions: number; views: number; clicks: number; engaged: boolean;
  qualifiedYes: number; score: number; country: string; device: string; source: string; leadId?: string;
  trail: { at: string; event: string; what: string }[];
};
export type SiteInterest = {
  available: boolean; days: number;
  totals: { visitors: number; returning: number; views: number; clicks: number; engaged: number; qualifiedYes: number; leads: number };
  byDay: { day: string; visitors: number; views: number }[];
  pages: { path: string; views: number }[]; clicks: { label: string; count: number }[];
  sources: { source: string; visitors: number }[]; countries: { country: string; visitors: number }[];
  visitors: InterestVisitor[];
};

const top = <T,>(m: Map<string, number>, n: number, f: (k: string, v: number) => T) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => f(k, v));

/** Anonymous interest from public pages, grouped per browser, hottest first. */
export const siteInterest = createServerFn({ method: "POST" })
  .inputValidator((input: { days?: number }) => z.object({ days: z.number().int().min(1).max(90).default(30) }).parse(input ?? {}))
  .handler(async ({ data }): Promise<SiteInterest> => {
    if ((await getGateUser()) !== "owner") throw new Error("Unauthorized");
    const empty: SiteInterest = { available: false, days: data.days, totals: { visitors: 0, returning: 0, views: 0, clicks: 0, engaged: 0, qualifiedYes: 0, leads: 0 }, byDay: [], pages: [], clicks: [], sources: [], countries: [], visitors: [] };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const since = new Date(Date.now() - data.days * 86400000).toISOString();
    const { data: rows, error } = await supabaseAdmin.from("mindprint_site_events" as never)
      .select("created_at,visitor,session,event,path,label,referrer_host,campaign,country,device")
      .gte("created_at", since).order("created_at", { ascending: true }).limit(20000);
    if (error) return empty;
    const events = (rows ?? []) as unknown as EventRow[];
    const per = new Map<string, InterestVisitor & { sess: Set<string>; days: Set<string> }>();
    const days = new Map<string, { v: Set<string>; views: number }>();
    const pages = new Map<string, number>(), clicks = new Map<string, number>(), sources = new Map<string, number>(), countries = new Map<string, number>();
    for (const e of events) {
      let v = per.get(e.visitor);
      if (!v) {
        v = { visitor: e.visitor, firstSeen: e.created_at, lastSeen: e.created_at, sessions: 0, views: 0, clicks: 0, engaged: false, qualifiedYes: 0, score: 0, country: e.country, device: e.device, source: e.campaign || e.referrer_host || "direct", trail: [], sess: new Set(), days: new Set() };
        per.set(e.visitor, v);
        sources.set(v.source, (sources.get(v.source) ?? 0) + 1);
        if (e.country) countries.set(e.country, (countries.get(e.country) ?? 0) + 1);
      }
      v.lastSeen = e.created_at; v.sess.add(e.session); v.days.add(e.created_at.slice(0, 10));
      const day = days.get(e.created_at.slice(0, 10)) ?? { v: new Set<string>(), views: 0 };
      day.v.add(e.visitor); days.set(e.created_at.slice(0, 10), day);
      if (e.event === "view") { v.views++; day.views++; pages.set(e.path, (pages.get(e.path) ?? 0) + 1); v.trail.push({ at: e.created_at, event: "Viewed", what: e.path }); }
      else if (e.event === "click") { v.clicks++; clicks.set(e.label, (clicks.get(e.label) ?? 0) + 1); v.trail.push({ at: e.created_at, event: "Clicked", what: e.label }); }
      else if (e.event === "engaged") { v.engaged = true; }
      else if (e.event === "qualify") { if (/yes$/.test(e.label)) v.qualifiedYes++; v.trail.push({ at: e.created_at, event: "Answered", what: e.label }); }
      else if (e.event === "lead") { v.leadId = e.label; v.trail.push({ at: e.created_at, event: "Submitted", what: "Lead form" }); }
    }
    const visitors = [...per.values()].map(({ sess, days: d, ...v }) => ({
      ...v, sessions: sess.size, trail: v.trail.slice(-12),
      score: v.views + v.clicks * 3 + v.qualifiedYes * 5 + (v.engaged ? 2 : 0) + (d.size > 1 ? 4 : 0) + (v.leadId ? 20 : 0),
    })).sort((a, b) => b.score - a.score || b.lastSeen.localeCompare(a.lastSeen));
    return {
      available: true, days: data.days,
      totals: {
        visitors: visitors.length, returning: [...per.values()].filter(v => v.days.size > 1).length,
        views: events.filter(e => e.event === "view").length, clicks: events.filter(e => e.event === "click").length,
        engaged: visitors.filter(v => v.engaged).length, qualifiedYes: visitors.filter(v => v.qualifiedYes >= 3).length,
        leads: visitors.filter(v => v.leadId).length,
      },
      byDay: [...days].sort((a, b) => a[0].localeCompare(b[0])).map(([day, x]) => ({ day, visitors: x.v.size, views: x.views })),
      pages: top(pages, 10, (path, views) => ({ path, views })),
      clicks: top(clicks, 12, (label, count) => ({ label, count })),
      sources: top(sources, 8, (source, visitors) => ({ source, visitors })),
      countries: top(countries, 8, (country, visitors) => ({ country, visitors })),
      visitors: visitors.slice(0, 40),
    };
  });
