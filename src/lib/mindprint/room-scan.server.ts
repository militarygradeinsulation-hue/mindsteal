/** Runs one Mindprint scan from an order row, with no browser open.
 * The owner's control room writes the order into the server-only vault table, then calls with its id only.
 * The address is public, so it does nothing except finish what a queued row already asks for, and it returns no private data. */
import { z } from "zod";
import { ADAPTERS } from "./adapters";
import { createPublicResearchProviderState } from "./public-research-provider.server";
import { runPublicSourceEnrichment, type AutofillResult } from "./autofill.functions";
import { extractEvidence } from "./extract";
import { linkedInProfileSlug } from "./public-source-discovery";
import { isUsableScanExpansion, readyAutofillSources } from "./scan-evidence-bridge";
import { selectScanDocuments } from "./scan-document-selection";
import { GOALS, type Mindprint } from "./types";
import { MAX_VAULT_BYTES } from "./vault-transport";

export const ORDER_PREFIX = "room-order:";
const OWNER = "owner", DAY = 86_400_000;
export const DAILY_SCANS = 10;
const orderSchema = z.object({
  url: z.string().trim().max(500).default(""), name: z.string().trim().max(120).default(""),
  company: z.string().trim().max(120).default(""), role: z.string().trim().max(120).default(""),
  goal: z.enum(GOALS as [string, ...string[]]).catch("Understand"),
}).refine(o => linkedInProfileSlug(o.url) || (!o.url && o.name.split(/\s+/).length >= 2 && o.company), "Give a LinkedIn profile URL, or a full name and a company.");
export type RoomOrder = z.infer<typeof orderSchema>;

/** The same steps as Analyze & Save on the scan page, for research that nobody edited. Throws when there is no attributable text. */
export function mindprintFromResearch(order: RoomOrder, r: AutofillResult, id: string, now: string): Mindprint {
  const slug = linkedInProfileSlug(order.url), url = slug ? "https://www.linkedin.com/in/" + slug : "";
  const name = (r.name || order.name).trim(), role = (r.role || order.role).trim(), company = (r.company || order.company).trim();
  if (!name) throw new Error("The person's name was not found. Give the name and company.");
  // Search listings are identity context only, never profile text.
  const li = r.sources.filter(s => s.kind === "linkedin" && s.evidenceClass !== "search_excerpt" && !s.title.startsWith("Search result corroboration:"));
  const profile = [r.about, ...li.flatMap(s => s.excerpts)].filter(Boolean).join("\n\n").trim();
  const posts = r.sources.some(s => s.kind === "linkedin_post") ? "" : r.posts.join("\n\n");
  const ctx = { connected: new Set<string>() }, ingested = ADAPTERS[2].ingest({ text: posts }, ctx);
  const results = [
    ADAPTERS[0].ingest({ url }, ctx),
    ADAPTERS[6].ingest({ text: profile, url, type: "linkedin_manual", observationType: "observed", name: "Public LinkedIn profile" }, ctx),
    { ...ingested, documents: ingested.documents.map(d => ({ ...d, name: d.name.replace("Pasted", "Public"), observationType: "observed" as const })) },
    ...readyAutofillSources(r.sources, r.graphEvidence).filter(isUsableScanExpansion).map(e => ADAPTERS[6].ingest({ text: e.text, type: e.type, name: e.name || e.type, url: e.url, observationType: "observed" }, ctx)),
  ];
  const { selected } = selectScanDocuments(results, 0, "Full Intelligence");
  if (!selected.length) throw new Error("Research found no text that belongs to this person. Give the employer, or run the scan in MindPrint.");
  return {
    id, subject: { name, role: role || "Role not provided", company: company || "Company not provided", headline: [role, company].filter(Boolean).join(", ") || "Headline not provided", linkedinUrl: url || undefined, ...(r.photoUrl ? { photoUrl: r.photoUrl, photoSource: "linkedin_public" as const } : {}) },
    goal: order.goal as Mindprint["goal"], depth: "Full Intelligence", sources: selected, evidence: extractEvidence(selected), createdAt: now, updatedAt: now, demo: false, favorite: false, pinned: false,
    dossier: r.dossier ?? undefined, researchGraph: r.graphEvidence, tags: [], stakeholderRole: "Unassigned", snapshots: [], crmStatus: "not_synced", aboutMe: "",
  } as Mindprint;
}

type Research = (o: RoomOrder) => Promise<AutofillResult>;
const research: Research = async (o) => {
  const slug = linkedInProfileSlug(o.url), url = slug ? "https://www.linkedin.com/in/" + slug : "", hint = { name: o.name, company: o.company, role: o.role };
  const pass = (quick: boolean) => runPublicSourceEnrichment(url, hint, createPublicResearchProviderState({ fullText: true, quick }), { skipCompetitors: true, quickResearch: quick });
  // Pages from a failed first pass are cached, so one quick pass usually finishes.
  try { return await pass(false); } catch (e) {
    if (/401|403|unauthoriz|429|quota|rate.limit|402/i.test(e instanceof Error ? e.message : "")) throw e;
    return pass(true);
  }
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function runRoomScan(db: any, id: string, look: Research = research): Promise<"done" | "failed" | "nothing"> {
  const table = () => db.from("mindprint_vault"), key = ORDER_PREFIX + id, stamp = () => new Date().toISOString();
  const found = await table().select("state,updated_at").eq("id", key).maybeSingle();
  if (found.error) throw new Error("order-read");
  const state = found.data?.state as { status?: string; order?: unknown } | undefined;
  if (state?.status !== "queued") return "nothing";
  // Conditional on the version read above, so two calls cannot both start this scan.
  const taken = await table().update({ state: { ...state, status: "running" }, updated_at: stamp() }).eq("id", key).eq("updated_at", found.data.updated_at).select("id");
  if (taken.error) throw new Error("order-claim");
  if (!taken.data?.length) return "nothing";
  const end = async (o: Record<string, unknown>) => { const r = await table().update({ state: { order: state.order, ...o }, updated_at: stamp() }).eq("id", key); if (r.error) throw new Error("order-end"); };
  try {
    const order = orderSchema.safeParse(state.order);
    if (!order.success) throw new Error(order.error.issues[0]?.message ?? "This order is not valid.");
    const day = await table().select("id").like("id", ORDER_PREFIX + "%").gte("updated_at", new Date(Date.now() - DAY).toISOString());
    if (day.error || (day.data ?? []).length > DAILY_SCANS) throw new Error(`Daily limit reached: ${DAILY_SCANS} scans from the control room in 24 hours.`);
    const r = await look(order.data);
    if (!r.ok) throw new Error(r.error || "Research sources are not available now.");
    const mp = mindprintFromResearch(order.data, r, "mp_" + crypto.randomUUID().replace(/-/g, "").slice(0, 12), stamp());
    // Added inside Postgres, so the large vault is never loaded here and other devices' work is untouched.
    const saved = await db.rpc("mindprint_apply_vault_delta", { p_id: OWNER, p_delta: JSON.parse(JSON.stringify({ fields: [], lists: [{ key: "mindprints", edits: [{ id: mp.id, value: mp }], order: [mp.id] }] })), p_max: MAX_VAULT_BYTES });
    if (saved.error || !saved.data?.ok) throw new Error("The Mindprint was made but not saved. Try again.");
    await end({ status: "done", mindprintId: mp.id, name: mp.subject.name, company: mp.subject.company, sources: mp.sources.length });
    return "done";
  } catch (e) {
    const note = e instanceof Error ? e.message.slice(0, 240) : "The scan did not finish.";
    console.error("[room-scan]", note);
    await end({ status: "failed", note });
    return "failed";
  }
}

export async function handleRoomScan(request: Request): Promise<Response> {
  const reply = (o: unknown, status = 200) => Response.json(o, { status, headers: { "Cache-Control": "no-store" } });
  const parsed = z.object({ id: z.string().uuid() }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return reply({ error: "Not found." }, 404);
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    return reply({ result: await runRoomScan(supabaseAdmin, parsed.data.id) });
  } catch (e) {
    console.error("[room-scan]", e instanceof Error ? e.message : "unknown");
    return reply({ error: "Something went wrong." }, 500);
  }
}
