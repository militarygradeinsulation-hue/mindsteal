import { auth, defineMcp } from "@lovable.dev/mcp-js";
import listMindprints from "./tools/list-mindprints";
import getMindprint from "./tools/get-mindprint";
import listCompanies from "./tools/list-companies";
import getResearchPlan from "./tools/get-research-plan";

// Vite inlines the stable ref; the published SUPABASE_URL may be a proxy.
const projectRef = import.meta.env["VITE_SUPABASE_PROJECT_ID"] ?? "project-ref-unset";

export default defineMcp({
  name: "mindprint-by-aetheris",
  title: "MINDPRINT by Aetheris",
  version: "0.1.0",
  instructions:
    "Read-only access to the signed-in user's MINDPRINT workspace (the access code linked to their account). Use list_mindprints to find people, get_mindprint for evidence-backed behavioral hypotheses with citations, list_companies for company workspaces, and get_research_plan to inspect source coverage gaps and discovery search queries for web scraping. Always present results as hypotheses with their confidence and sources, never as facts about a person. Never infer protected or sensitive traits, diagnose, or impersonate anyone.",
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    acceptedAudiences: "authenticated",
  }),
  tools: [listMindprints, getMindprint, listCompanies, getResearchPlan],
});
