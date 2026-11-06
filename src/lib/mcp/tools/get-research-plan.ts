import { defineTool, ToolError } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { buildScraperResearchPlan } from "@/lib/mindprint/scraper-ingest";
import { readCallerVault } from "../vault";

export default defineTool({
  name: "get_research_plan",
  title: "Get Research & Scraping Plan",
  description:
    "Inspect a Mindprint's source-coverage readiness, already-captured URLs, and multi-lane web discovery search queries for scraping.",
  inputSchema: {
    id: z.string().max(200).optional().describe("Optional Mindprint id from list_mindprints."),
    name: z.string().max(120).optional().describe("Subject's full name (if planning for a new or matched person)."),
    company: z.string().max(120).optional().describe("Subject's company or employer."),
    role: z.string().max(120).optional().describe("Subject's role or title."),
    linkedinUrl: z.string().max(500).optional().describe("Subject's LinkedIn profile URL."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ id, name, company, role, linkedinUrl }, ctx) => {
    const { mindprints } = await readCallerVault(ctx);
    const existing = id
      ? mindprints.find((m) => m.id === id)
      : name
        ? mindprints.find((m) => m.subject.name.toLowerCase() === name.trim().toLowerCase())
        : undefined;
    if (id && !existing) {
      throw new ToolError("No Mindprint with that id in your workspace. Call list_mindprints for valid ids.");
    }
    const plan = buildScraperResearchPlan({
      name,
      company,
      role,
      linkedinUrl,
      existing,
    });
    if (!plan.subject.name && !plan.subject.linkedinUrl) {
      throw new ToolError("Provide either a valid Mindprint id, a subject name, or a LinkedIn profile URL.");
    }
    const lines = [
      `Research plan for ${plan.subject.name || plan.subject.linkedinUrl}${plan.subject.company ? ` @ ${plan.subject.company}` : ""}`,
      plan.readiness
        ? `Readiness: ${plan.readiness.label} (${plan.readiness.substantiveSources} substantive sources across ${plan.readiness.independentDomains} independent domains; ${plan.readiness.traceableEvidence} traceable evidence items).`
        : "Readiness: New subject (0 saved sources).",
      ...(plan.readiness?.issues.map((i) => `• Issue: ${i}`) ?? []),
      ...(plan.readiness?.nextSteps.map((s) => `• Next step: ${s}`) ?? []),
      `Captured URLs (${plan.capturedUrls.length}): ${plan.capturedUrls.slice(0, 10).join(", ") || "none"}`,
      `Discovery queries (${plan.queries.all.length}):\n${plan.queries.all.slice(0, 12).map((q) => `  - ${q}`).join("\n")}`,
    ];
    return {
      content: [{ type: "text", text: lines.join("\n") }],
      structuredContent: { plan },
    };
  },
});
