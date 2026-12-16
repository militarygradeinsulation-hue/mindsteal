import { describe, expect, it } from "vitest";
import { SEED_STATE } from "./seed";
import { sampleProfile, linkedReports } from "../../../tests/report-ui/intelligence-view-sample";
import { buildWorkspaceNetwork, networkRouteFocus } from "./workspace-network";
import type { AppState, Mindprint, CompanyWorkspace } from "./types";

const at = "2026-12-01";
const a = sampleProfile;
const b: Mindprint = {...a, id: "other", subject: {...a.subject, name:"Other Person"}, evidence:[],sources:[],dossier:undefined,goldenReportIds:[]};
const workspace: CompanyWorkspace = {
  id:"company", name:"Example Works", actions:[], createdAt:at, updatedAt:at,
  members:[
    {id:"m1",name:a.subject.name,role:"Director",department:"Ops",mindprintId:a.id,consentStatus:"authorized",createdAt:at,updatedAt:at},
    {id:"m2",name:b.subject.name,role:"Director",department:"Ops",mindprintId:b.id,consentStatus:"pending",createdAt:at,updatedAt:at},
  ],
  goldenReports:linkedReports.map(x=>x.report),
};
const state: AppState = {...SEED_STATE,mindprints:[a,b,{...b,id:"demo",demo:true}],companyWorkspaces:[workspace],
  reminders:[{id:"prep",mindprintId:a.id,title:"Review",at}],
  reports:[{id:"r1",mindprintId:a.id,version:1,createdAt:at,overall:0,evidenceCount:3},
    {id:"r2",mindprintId:b.id,version:1,createdAt:at,overall:0,evidenceCount:0}],
  relationships:[{id:"r",fromId:"p:"+a.id,toId:"c:Example Works",type:"collaborated",status:"confirmed",createdAt:at,updatedAt:at}],
};
const moduleFor=(id:string,mpId:string,source=state,owner=true)=>buildWorkspaceNetwork(source,mpId,owner).modules.find(m=>m.id===id)!;

describe("shared workspace intelligence network",()=>{
  it("represents the sidebar and original visual modules without a second data store",()=>{
    const graph=buildWorkspaceNetwork(state,"",true);
    expect(graph.modules.map(m=>m.id)).toEqual(expect.arrayContaining(["overview","council","scan","mindprints","leads","campaigns","accounts","companies","visual","prep","messages","reply","resume","simulator","evidence","map","reports","golden","integrations","settings","brain","trail"]));
    expect(moduleFor("mindprints","").count).toBe(2);
    expect(buildWorkspaceNetwork(state,"",false).modules.some(m=>m.id==="campaigns")).toBe(false);
    expect(buildWorkspaceNetwork(state,"demo",true).person).toBeUndefined();
  });
  it("keeps counts, reports, company authorization, and confirmed connections scoped to the real profile",()=>{
    expect(moduleFor("evidence",a.id).count).toBe(a.evidence.length);
    expect(moduleFor("reports",a.id).items.map(x=>x.href)).toEqual(["/reports/r1"]);
    expect(moduleFor("reports",b.id).items.map(x=>x.href)).toEqual(["/reports/r2"]);
    expect(moduleFor("golden",a.id).count).toBe(1);
    expect(moduleFor("golden",b.id).count).toBe(0);
    expect(moduleFor("companies",a.id).count).toBe(1);
    expect(moduleFor("companies",b.id).count).toBe(0);
    expect(moduleFor("map",a.id).count).toBe(1);
    expect(moduleFor("map",b.id).count).toBe(0);
    expect(moduleFor("prep",b.id).count).toBe(0);
    expect(moduleFor("reply",a.id).scope).toBe("workspace");
    expect(moduleFor("campaigns",a.id).scope).toBe("workspace");
    expect(moduleFor("trail",a.id).count).toBeGreaterThan(0);
    expect(moduleFor("reports",a.id,{...state,reports:[]}).count).toBe(0);
  });
  it("opens the existing tools with explicit identity context and no private draft text in the URL",()=>{
    for(const m of ["prep","messages","simulator","map","reports","evidence","council"]) {
      const href=moduleFor(m,a.id).href;
      const [path,search]=href.split("?");
      expect(networkRouteFocus(path,search)).toBe(a.id);
    }
    expect(moduleFor("trail",a.id).href).toBe("/mindprints/"+a.id+"?view=trail");
    expect(moduleFor("visual",a.id).href).toBe("/compare?ids="+a.id+"&panel=visuals");
    expect(networkRouteFocus("/compare","?ids=other,first")).toBeUndefined();
    expect(networkRouteFocus("/compare","?ids=other&company=company")).toBeUndefined();
    expect(networkRouteFocus("/mindprints/a%20b","?view=trail")).toBe("a b");
    expect(networkRouteFocus("/reply","?mp=other")).toBeUndefined();
  });
});
