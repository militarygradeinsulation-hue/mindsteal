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
  const lines=[
    "I felt proud when our regional expansion team delivered the first project ahead of schedule.",
    "I worry that regional expansion will stretch our delivery capacity too far.",
    "I think customer feedback matters more than the regional expansion schedule.",
    "We could pilot regional expansion with a smaller delivery team before committing."
  ];
  if(new URLSearchParams(location.search).has("portrait")){
    for(let i=0;i<160;i++)lines.push("I delivered a software research project "+i+" with the regional expansion team.");
  }
  const docs=lines.map((text,i)=>({...sampleProfile.sources[1],id:"reflection-"+i,name:"Taylor Example interview "+(i+1),date:"2022-05-01",url:"https://example.org/reflection/"+i,text}));
  const person:typeof sampleProfile & {subject:typeof sampleProfile.subject & {photoUrl?:string}}={...sampleProfile,sources:[...sampleProfile.sources,...docs],evidence:[...sampleProfile.evidence,...docs.map((doc,i)=>({
    ...sampleProfile.evidence[0],id:"reflection-record-"+i,sourceId:doc.id,sourceName:doc.name,rawExcerpt:doc.text,sourceUrl:doc.url,date:doc.date
  }))]};
  if(new URLSearchParams(location.search).has("portrait")){
    const tile=document.createElement("canvas");
    tile.width=128;tile.height=160;
    const context=tile.getContext("2d")!;
    context.fillStyle="#d6ae83";context.fillRect(0,0,128,160);
    context.fillStyle="#00ff00";context.fillRect(10,8,108,16);
    context.fillStyle="#00ffff";context.fillRect(30,64,14,10);context.fillRect(84,64,14,10);
    context.fillStyle="#ff00ff";context.fillRect(45,110,38,6);
    person.subject={...person.subject,photoUrl:tile.toDataURL()};
  }
  root.render(<MindSpace mp={person} model={buildModel(person)}/>);
}else if(new URLSearchParams(window.location.search).has("full-report")){
  const routeTree=createRootRoute({component:()=> <main className="mx-auto max-w-[1500px] p-3 sm:p-6"><BrainConnectionPathPanel mp={sampleProfile} model={buildModel(sampleProfile)}/></main>});
  const router=createRouter({routeTree,history:createMemoryHistory({initialEntries:["/"]})});
  root.render(<RouterProvider router={router}/>);
}else root.render(<main className="mx-auto max-w-[1500px] bg-[#080d14] p-3 text-white sm:p-6"><BrainCodeDossier report={report} standalone/></main>);

