import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const source = (path: string) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const server = source("src/lib/mindprint/campaign-studio.functions.ts");
const route = source("src/routes/_app.campaigns.tsx");
const nav = source("src/components/mp/shell.tsx");
const sql = source("docs/database/mindprint-campaigns.sql");

describe("Mindprint Campaign Studio", () => {
  it("requires owner identity before returning drafts or sending anything", () => {
    expect(server).toContain('if ((await getGateUser()) !== "owner")');
    expect(server).toContain("await ownerOnly()");
    expect(route).toContain('if (user !== "owner") throw redirect({ to: "/overview" })');
    expect(nav).toContain('n.to !== "/campaigns" || isOwner');
  });
  it("does not silently subscribe or email the imported lead database", () => {
    expect(server).toContain('db.from("mindprint_import_contacts").select("id", { count: "exact", head: true })');
    expect(server).not.toContain('from("mindprint_import_contacts").select("email"');
    expect(server).not.toContain('"/contacts", "POST"');
    expect(server).toContain("verifiedAudience: z.literal(true)");
  });
  it("must save, send a test, and explicitly confirm before segment broadcast", () => {
    expect(server).toContain('z.literal("SEND TO OPTED-IN SEGMENT")');
    expect(server).toContain('!draft.test_sent_at');
    expect(server).toContain('!draft.segment_id');
    expect(server).toContain('send: true');
    expect(server).toContain('status: "delivery_unknown"');
    expect(route).toContain('verifiedAudience: true');
    for (const industry of ["Manufacturing", "Professional services", "Engineering / IT"]) expect(route).toContain(industry);
    expect(route).toContain('disabled={!canLaunch || !!pending}');
  });
  it("includes required unsubscribe controls and sender information", () => {
    expect(server).toContain("{{{RESEND_UNSUBSCRIBE_URL}}}");
    expect(server).toContain('process.env["CAMPAIGN_POSTAL_ADDRESS"]');
    expect(server).toContain('process.env["CAMPAIGN_FROM_EMAIL"]');
    expect(server).toContain('process.env["CAMPAIGN_TEST_EMAIL"]');
    expect(server).toContain('https://api.resend.com');
    expect(server).not.toContain("LOVABLE_API_KEY");
  });
  it("has RLS and explicit server-only access rather than client table rights", () => {
    expect(sql).toContain("ENABLE ROW LEVEL SECURITY");
    expect(sql).toContain("FORCE ROW LEVEL SECURITY");
    expect(sql).toContain("REVOKE ALL ON public.mindprint_campaigns FROM PUBLIC, anon, authenticated");
    expect(sql).toContain("GRANT SELECT, INSERT, UPDATE, DELETE ON public.mindprint_campaigns TO service_role");
  });
});
