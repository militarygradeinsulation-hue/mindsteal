import { describe, expect, it } from "vitest";
import { MAX_DOSSIER_RESEARCH_DOCS, buildBalancedDossierCorpus } from "./balanced-dossier-corpus";
import { mindprintResearchFootprint, professionalFootprintChannel } from "./research-footprint";
import type { Mindprint, SourceDocument } from "./types";
import { extractEvidence } from "./extract";

const text = "An executive described developing a customer-first business model, leading a team, and assessing measurable outcomes. ".repeat(4);
const urls = [
  "https://linkedin.com/in/alexhormozi",
  "https://linkedin.com/posts/alexhormozi_business-activity-1",
  "https://acquisition.com/",
  "https://acquisition.com/training/leads7",
  "https://open.spotify.com/show/show-id",
  "https://open.spotify.com/episode/episode-id",
  "https://podchaser.com/creators/alex-hormozi",
  "https://podcasts.apple.com/podcast/episode-id",
  "https://youtube.com/watch?v=fullinterview",
  "https://music.youtube.com/watch?v=interview",
  "https://equalman.com/alex-hormozi",
  "https://howiinvestpodcast.com/e103",
  "https://x.com/alexhormozi",
  "https://instagram.com/alexhormozi",
  "https://university.example.edu/alumni/alex-hormozi",
  "https://media.example.com/news/alex",
  "https://press.example.com/feature/alex",
  "https://publisher.example.com/article/alex",
  "https://substack.com/@alexhormozi",
  "https://github.com/example-company",
  "https://events.example.com/conference/speaker-alex",
  "https://books.example.com/publications/alex",
  "https://blog.example.com/alex-hormozi",
];
const saved: SourceDocument[] = urls.slice(0,15).map((url,i)=>({
  id:"saved-"+i,url,type:i===0?"linkedin_manual":i===1?"linkedin_post":"website",
  name:i===4?"Alex Hormozi podcast episode":i===14?"Vanderbilt University alumni":"Alex public source "+i,
  date:"2026-10-31",text:text+" Source "+i,observationType:i<6?"user_provided":"observed",reliability:.7,
}));
const fixture: Mindprint = {
  id:"reference-alex-h",subject:{name:"Alex Hormozi",headline:"Entrepreneur",role:"Co-founder",company:"Acquisition.com",linkedinUrl:urls[0]},
  goal:"Understand",depth:"Full Intelligence",sources:saved,evidence:[],
  dossier:{
    generatedAt:"2026-10-31",summary:"Historical professional record.",location:"",
    education:[],career:[],businesses:[],
    links:[{platform:"X",url:urls[12],note:"Public profile"},{platform:"Instagram",url:urls[13],note:"Public profile"}],
    topics:[],psychology:{overview:"",motivators:[],workingStyle:[],decisionStyle:[],pressurePoints:[],howToEngage:[]},
    mbti:null,sources:urls.map(url=>({url,title:url,kind:""})),searchedPages:23,
  },
  createdAt:"2026-10-31",updatedAt:"2026-10-31",demo:false,favorite:false,pinned:false,
  tags:[],stakeholderRole:"Unassigned",snapshots:[],crmStatus:"not_synced",
};

describe("Alex H 39-page reference workflow invariants",()=>{
  it("keeps the entire 15-source corpus in dossier synthesis and retains source indexes",()=>{
    const docs=saved.map(source=>({url:source.url!,title:source.name,text:source.text}));
    const corpus=buildBalancedDossierCorpus(docs);
    expect(corpus).toContain("### SOURCE 14");
    for(const source of docs) expect(corpus).toContain(source.url);
    expect(MAX_DOSSIER_RESEARCH_DOCS).toBe(35);
  });
  it("does not silently throw away sources 23 through 35",()=>{
    const docs=Array.from({length:35},(_,i)=>({
      url:"https://publisher-"+i+".example/biography",title:"Publisher "+i,
      attribution:i===0?"exact_linkedin":undefined,
      text:"The public biography describes work experience and education. ".repeat(300),
    }));
    const corpus=buildBalancedDossierCorpus(docs);
    expect(corpus).toContain("### SOURCE 34");
    expect(corpus).toContain("https://publisher-34.example/biography");
    expect(corpus.length).toBeLessThan(230000);
    expect(corpus.indexOf("### SOURCE 34")).toBeGreaterThan(corpus.indexOf("### SOURCE 22"));
  });
  it("represents the scanned footprint without confusing 23 cited pages with 15 captured documents",()=>{
    const result=mindprintResearchFootprint(fixture);
    expect(result.savedTexts).toBe(15);
    expect(result.citedPages).toBe(8);
    expect(result.records.length).toBe(23);
    expect(result.channels.find(x=>x.name==="Podcasts & interviews")!.count).toBeGreaterThan(3);
    expect(result.channels.find(x=>x.name==="Company & training")!.count).toBeGreaterThan(0);
    expect(result.independentDomains).toBeGreaterThan(0);
  });
  it("does not manufacture behavioral observations from LinkedIn enrichment records or blocked-page snippets",()=>{
    const structured: SourceDocument = {
      ...saved[0],id:"provider",type:"linkedin_connector",observationType:"observed",
      name:"Social Fetch provider record",text:"About: The executive makes measured decisions based on market data and strategy."
    };
    const snippet: SourceDocument = {
      ...saved[0],id:"snippet",type:"website",observationType:"observed",
      name:"Search result corroboration: Business biography",
      text:"He favors data, pricing, and profit. These are search-result snippets, not full speech."
    };
    expect(extractEvidence([structured,snippet])).toHaveLength(0);
    expect(extractEvidence([saved[1]]).length).toBeGreaterThan(0);
  });
  it("classifies every major research lane in the report without fabricating fetched content",()=>{
    expect(professionalFootprintChannel("https://open.spotify.com/episode/ep","Episode")).toBe("Podcasts & interviews");
    expect(professionalFootprintChannel("https://linkedin.com/posts/alex_post-123","Post")).toBe("Professional posts");
    expect(professionalFootprintChannel("https://university.edu/alumni/alex","Alumni")).toBe("Education & alumni");
    expect(professionalFootprintChannel("https://acquisition.com/training/leads7","Training")).toBe("Company & training");
    expect(professionalFootprintChannel("https://youtube.com/watch?v=123","Interview")).toBe("Video & talks");
    expect(professionalFootprintChannel("https://github.com/example","Code")).toBe("Developer & technical");
  });
});
