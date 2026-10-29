import { createFileRoute } from "@tanstack/react-router";
import { CompanyWorkspacePage } from "@/components/mp/company-workspace";

export const Route = createFileRoute("/_app/company-mindprint")({
  validateSearch: (s: Record<string, unknown>): { workspace?: string; tab?: string } => ({ workspace: typeof s.workspace === "string" ? s.workspace : undefined, tab: typeof s.tab === "string" ? s.tab : undefined }),
  head: () => ({ meta: [
    { title: "Company Mindprint — MINDPRINT by Aetheris" },
    { name: "description", content: "Private, consent-aware organizational intelligence from your team's cited professional communication evidence." },
    { property: "og:title", content: "Company Mindprint — MINDPRINT by Aetheris" },
    { property: "og:description", content: "Explore documented reporting lines, evidence-backed organizational patterns and actionable coordination watch items." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: CompanyPage,
});
function CompanyPage() { const { workspace, tab } = Route.useSearch(); return <CompanyWorkspacePage workspaceId={workspace} initialTab={tab}/>; }
