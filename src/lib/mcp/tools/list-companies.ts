import { defineTool } from "@lovable.dev/mcp-js";
import { authorizedCompanyScans } from "@/lib/mindprint/collaboration";
import { readCallerVault } from "../vault";

export default defineTool({
  name: "list_companies",
  title: "List company workspaces",
  description: "List company workspaces in the caller's linked MINDPRINT account with members, consent status and owner-entered reporting lines.",
  inputSchema: {},
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async (_args, ctx) => {
    const { mindprints, companies } = await readCallerVault(ctx);
    const rows = companies.map((w) => {
      const authorized = new Set(authorizedCompanyScans(w, mindprints).map((m) => m.id));
      const byId = new Map((w.members ?? []).map((m) => [m.id, m.name]));
      return {
        id: w.id,
        name: w.name,
        industry: w.industry ?? "",
        members: (w.members ?? []).map((m) => ({
          name: m.name,
          role: m.role ?? "",
          department: m.department ?? "",
          consent: String(m.consentStatus ?? "pending"),
          // Only authorized linked scans are exposed for use with get_mindprint.
          mindprintId: m.mindprintId && authorized.has(m.mindprintId) ? m.mindprintId : null,
          reportsTo: m.reportsToMemberId ? byId.get(m.reportsToMemberId) ?? null : null,
        })),
      };
    });
    const text = rows.length
      ? rows.map((c) => `${c.name}: ${c.members.length} members, ${c.members.filter((m) => m.mindprintId).length} with authorized Mindprints`).join("\n")
      : "No company workspaces.";
    return { content: [{ type: "text", text }], structuredContent: { companies: rows, note: "Reporting lines are owner-entered; nothing here is inferred." } };
  },
});
