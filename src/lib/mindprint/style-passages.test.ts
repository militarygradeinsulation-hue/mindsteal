import { describe, expect, it } from "vitest";
import { personalityColor, ownVoiceSentences } from "./style-profile";
import { fillProfessionalFields, publicVoiceTarget } from "./voice-plan";
import type { Mindprint, SourceDocument } from "./types";

const url = "linkedin.com/in/jordan-river";
const writing = "We must cut costs now because the data shows a measurable defect rate. We will drive results by Friday.";
function profile(text:string, props:Partial<SourceDocument> = {}):Mindprint {
  return {id:"mp1",goal:"Understand",depth:"Quick Scan",createdAt:"",updatedAt:"",demo:false,favorite:false,pinned:false,
    tags:[],stakeholderRole:"Unassigned",snapshots:[],crmStatus:"not_synced",subject:{headline:"",name:"Jordan River",company:"Example Group",role:"",linkedinUrl:url},
    sources:[{id:"a",type:"company_bio",name:"Example",url:"https://example.org/article",
      text,date:"2026-01-01",reliability:.8,observationType:"observed",...props}],evidence:[]} satisfies Mindprint;
}

describe("automatic communication color",()=>{
  it("reads a multiline byline from a legacy bio and stops before comments",()=>{
    const mp=profile("Article\nPublished by\nJordan River\non\nNovember 19, 2026\n"+writing+"\nComments\nWe love our team and community!");
    const read=personalityColor(mp);
    expect(read?.profile.color.name).toBe("Red");
    expect(read?.tentative).toBe(true);
    expect(read?.examples[0].url).toBe("https://example.org/article");
    expect(read?.profile.quotes).toBe(2);
    expect(publicVoiceTarget(mp)?.name).toBe("Jordan River");
  });
  it("uses only About in an exact professional record and recovers missing fields",()=>{
    const text="# Jordan River\n- **Title**: Operations Lead\n- **Company**: [Example Group](https://example.org)\n## About\n"+writing+"\n## Employment History\nI love my team and I love the community!\n## Skills\nManagement";
    const mp=profile(text,{url,type:"linkedin_manual"});
    mp.subject.company="Company not provided";
    const filled=fillProfessionalFields(mp);
    expect(filled.subject.company).toBe("Example Group");
    expect(filled.subject.role).toBe("Operations Lead");
    expect(ownVoiceSentences(mp).length).toBe(2);
    expect(personalityColor(profile(text,{url:url+"-other",type:"linkedin_manual"}))).toBeNull();
    expect(personalityColor(profile(text.replace("## About","## Other"),{url,type:"linkedin_manual"}))).toBeNull();
  });
  it("keeps named speech, drops hosts and deduplicates syndication",()=>{
    const mp=profile("Host: I think we should celebrate the entire team!\nJordan River: "+writing+"\nOther Guest: I love our amazing community!");
    mp.sources.push({...mp.sources[0],id:"b",text:"Jordan River said, “"+writing+"”"});
    expect(ownVoiceSentences(mp).map(q=>q.text).join(" ")).toBe(writing);
    expect(personalityColor(profile("“"+writing+"” said Jordan River."))?.profile.color.name).toBe("Red");
  });
  it("never guesses from job, name, mismatched speaker, review pages, previews or notes",()=>{
    for(const mp of [
      profile("Jordan River is CEO of Example Group. "+writing),
      profile("By Jordan Rivers\n"+writing),
      profile("Other Guest: "+writing),
      profile("Jordan River: "+writing,{name:"Search result corroboration: Example"}),
      profile("Jordan River: "+writing,{observationType:"inferred"}),
      profile("Jordan River: "+writing,{id:"src_owner_observations",observationType:"user_provided"}),
      profile("By Jordan River\nWe saw the clouds drift across the quiet valley."),
    ]) expect(personalityColor(mp)).toBeNull();
  });
  it("avoids unanchored and demo searches, only sends public identity fields",()=>{
    const mp=profile("I am a note.");
    expect(publicVoiceTarget(mp)).toEqual({name:"Jordan River",company:"Example Group",linkedinUrl:"https://www.linkedin.com/in/jordan-river"});
    expect(publicVoiceTarget({...mp,demo:true})).toBeNull();
    expect(publicVoiceTarget({...mp,subject:{...mp.subject,company:"",linkedinUrl:""}})).toBeNull();
  });
});
