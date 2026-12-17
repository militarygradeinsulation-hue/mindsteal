import {MindSpace} from "../../src/components/mp/mind-space";
import {createRoot} from "react-dom/client";
import {createRootRoute,createRouter,createMemoryHistory,RouterProvider} from "@tanstack/react-router";
import {BrainConnectionPathPanel} from "../../src/components/mp/brain-connection-path-panel";
import {buildModel} from "../../src/lib/mindprint/model";
import {BrainCodeDossier} from "../../src/components/mp/brain-code-dossier";
import {buildBrainCodeReport} from "../../src/lib/mindprint/brain-code-report";
import {websiteReport} from "../../src/lib/mindprint/public-brain-code";
import {sampleProfile} from "./intelligence-view-sample";
import type {SourceDocument} from "../../src/lib/mindprint/types";
import "../../src/styles.css";
const source:SourceDocument={id:"public-interview",name:"Taylor Example professional interview",type:"linkedin_manual",observationType:"observed",reliability:.9,url:"https://example.org/taylor",date:"2026-12-14",text:"I look for patterns and build the structure that lets teams make better decisions. I question assumptions and follow the handoffs to find the root cause. I prefer measurable improvement over more software."};
const report=websiteReport(buildBrainCodeReport({...sampleProfile,id:"website-fixture",createdAt:"2026-12-15",updatedAt:"2026-12-15",dossier:undefined,sources:[source],evidence:[]},true),"1234567890abcdef1234567890abcdef");
const root=createRoot(document.getElementById("root")!);
if(new URLSearchParams(window.location.search).has("room")){
  root.render(<MindSpace mp={sampleProfile} model={buildModel(sampleProfile)}/>);
}else if(new URLSearchParams(window.location.search).has("full-report")){
  const routeTree=createRootRoute({component:()=> <main className="mx-auto max-w-[1500px] p-3 sm:p-6"><BrainConnectionPathPanel mp={sampleProfile} model={buildModel(sampleProfile)}/></main>});
  const router=createRouter({routeTree,history:createMemoryHistory({initialEntries:["/"]})});
  root.render(<RouterProvider router={router}/>);
}else root.render(<main className="mx-auto max-w-[1500px] bg-[#080d14] p-3 text-white sm:p-6"><BrainCodeDossier report={report} standalone/></main>);

