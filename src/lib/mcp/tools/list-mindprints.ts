import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { buildModel } from "@/lib/mindprint/model";
import { readCallerVault } from "../vault";

export default defineTool({
  name: "list_mindprints",
  title: "List Mindprints",
  description: "List the people profiled in the caller's linked MINDPRINT workspace, optionally filtered by name, company or role.",
  inputSchema: {
    query: z.string().max(100).optional().describe("Optional text to match against name, company, role or headline."),
    limit: z.number().int().min(1).max(100).optional().describe("Maximum results (default 50)."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ query, limit }, ctx) => {
    const { mindprints } = await readCallerVault(ctx);
    const q = query?.trim().toLowerCase();
    const rows = mindprints
      .filter((m) => !q || [m.subject.name, m.subject.company, m.subject.role, m.subject.headline].some((v) => (v ?? "").toLowerCase().includes(q)))
      .sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""))
      .slice(0, limit ?? 50)
      .map((m) => {
        const model = buildModel(m);
        return {
          id: m.id,
          name: m.subject.name,
          role: m.subject.role ?? "",
          company: m.subject.company ?? "",
          evidenceCount: model.evidenceCount,
          evidenceConfidence: model.overall.label,
          updatedAt: m.updatedAt ?? "",
        };
      });
    const text = rows.length
      ? rows.map((r) => `${r.id}: ${r.name}${r.role ? `, ${r.role}` : ""}${r.company ? ` @ ${r.company}` : ""} (${r.evidenceCount} evidence, ${r.evidenceConfidence} evidence confidence)`).join("\n")
      : "No Mindprints match.";
    return { content: [{ type: "text", text }], structuredContent: { mindprints: rows, total: mindprints.length } };
  },
});
