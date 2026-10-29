import { createFileRoute } from "@tanstack/react-router";
import { CompanyWorkspacePage } from "@/components/mp/company-workspace";
export const Route=createFileRoute("/_app/companies")({
 validateSearch:(s:Record<string,unknown>):{workspace?:string;tab?:string}=>({workspace:typeof s.workspace==="string"?s.workspace:undefined,tab:typeof s.tab==="string"?s.tab:undefined}),
 head:()=>({meta:[{title:"Companies — MINDPRINT by Aetheris"},{name:"description",content:"Private company workspaces, authorized team evidence and explicit workflow networks."},{property:"og:title",content:"Companies — MINDPRINT by Aetheris"},{property:"og:description",content:"Explore company communication patterns and evidence-backed coordination scenarios."},{property:"og:type",content:"website"},{name:"twitter:card",content:"summary"}]}),
 component:Companies,
});
function Companies(){const {workspace,tab}=Route.useSearch();return <CompanyWorkspacePage workspaceId={workspace} initialTab={tab}/>;}
