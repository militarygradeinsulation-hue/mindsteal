import type { Mindprint, SourceDocument, EvidenceRecord, CompanyGoldenReport } from "../../src/lib/mindprint/types";

export const decisionText="We changed our regional expansion plan because customer feedback showed insufficient project delivery capacity.";
export const secondDecision="We changed our regional expansion plan because supply costs increased beyond our planned budget.";
const careerText="Taylor Example served as Operations Director at Example Works from 2020 - 2023. Taylor Example also served as Project Manager at Northline Studio. "+decisionText;
const docs:SourceDocument[]=[
  {id:"s-career",type:"linkedin_manual",name:"Career interview",url:"https://example.org/career",date:"2020-06-01",text:careerText,observationType:"user_provided",reliability:.8},
  {id:"s-decision",type:"linkedin_manual",name:"Operations interview",url:"https://example.org/operations",date:"2024-05-01",text:secondDecision,observationType:"user_provided",reliability:.8},
];
const passages=[decisionText,secondDecision];
const evidence:EvidenceRecord[]=docs.map((d,i)=>({
  id:"record-"+i,sourceId:d.id,sourceType:d.type,sourceName:d.name,sourceUrl:"https://incorrect.example/stale-citation",date:d.date,
  rawExcerpt:passages[i],normalizedSignal:"Documented work",category:"execution",signals:["fact.professional"],weight:1,recencyWeight:1,confidence:65,observationType:"user_provided",sourceReliability:.8,
}));
export const sampleProfile={
  id:"intelligence-view-fixture",subject:{name:"Taylor Example",role:"Operations Director",company:"Example Works",headline:"Documented professional profile"},
  sources:docs,evidence:[...evidence,{...evidence[0],id:"fake",rawExcerpt:"We invented an unsupported professional accomplishment."}],
  demo:false,tags:[],snapshots:[],goldenReportIds:["linked"],attachedGoldenReports:[],
  dossier:{generatedAt:"2024-05-01",summary:"",location:"",topics:[],mbti:null,sources:[],searchedPages:0,
    psychology:{workingStyle:[],decisionStyle:[],motivators:[],pressurePoints:[],overview:"",howToEngage:[]},
    education:[],businesses:[],links:[],
    career:[
      {title:"Operations Director",organization:"Example Works",years:"2020 - 2023",sourceUrl:docs[0].url},
      {title:"Project Manager",organization:"Northline Studio",years:"2011 - 2012",sourceUrl:docs[0].url},
    ],
  },
} as unknown as Mindprint;
const report=(id:string,title:string):CompanyGoldenReport=>({id,title,fileName:id+".txt",uploadedAt:"2025-01-10",companyName:"Example Works",executiveSummary:"Documented business delivery review.",findings:[],deletedAt:undefined} as unknown as CompanyGoldenReport);
export const linkedReports=[{report:report("linked","Linked company review")},{report:report("unlinked","Unlinked company report")},{report:{...report("deleted","Deleted company report"),deletedAt:"2025-01-11",matchedMindprintIds:[sampleProfile.id]}}];