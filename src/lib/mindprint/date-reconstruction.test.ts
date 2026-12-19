import { describe,expect,it } from "vitest";
import { reconstructEventDates,chartDate,dateLabel } from "./date-reconstruction";
import { buildLifeTrail,type Moment } from "./life-trail";
import { timelineGroups,eventBranches } from "./trail-branches";
import { sampleProfile } from "../../../tests/report-ui/intelligence-view-sample";
const moment=(detail:string,more:Partial<Moment>={}):Moment=>({id:"event",kind:"Decision",title:detail,detail,date:"",source:"Interview",sourceKey:"saved:s-career",origin:"Profile",...more});
const doc=(id:string,text:string,url="https://example.org/"+id)=>({...sampleProfile.sources[0],id,name:id,text,url,date:"2026-01-01"});
const text="We launched the regional delivery program.";
describe("reconstructing undated professional events",()=>{
  it("charts a corroborated event separately from its original unknown date",()=>{
    const row=moment(text);
    const mp={...sampleProfile,sources:[doc("a",text),doc("b","In 2019, we launched the regional delivery program."),doc("c","We launched the regional delivery program in 2019.")]};
    const result=reconstructEventDates(mp,[row]).get(row.id)!;
    expect(result.kind).toBe("corroborated");expect(result.year).toBe("2019");expect(result.anchors.map(a=>a.sourceKey)).toEqual(["saved:b","saved:c"]);
    const placed={...row,dateResolution:result};
    expect(placed.date).toBe("");expect(chartDate(placed)).toBe("2019");expect(dateLabel(placed)).toMatch(/^2019 \((?:source-linked|corroborated)\)$/);
    expect(timelineGroups([placed])[0].year).toBe("2019");
    const dated=moment(result.anchors[0].quote,{id:"dated",sourceKey:"saved:b",date:"2019"});
    expect(eventBranches([placed,dated],placed)[0].kind).toBe("Date evidence");
  });
  it("retains conflicts, rejects timestamp-only, shared words and subordinate-clause dates",()=>{
    const mp={...sampleProfile,sources:[doc("a","In 2018, we launched the regional delivery program."),doc("b","In 2020, we launched the regional delivery program.")]};
    const row=moment(text),conflict=reconstructEventDates(mp,[row]).get(row.id)!;
    expect(conflict.kind).toBe("conflict");expect(chartDate({...row,dateResolution:conflict})).toBe("");
    const other={...mp,sources:[doc("a","We launched the regional delivery program. Published 2020."),doc("b","In 2021, they launched the regional delivery program."),doc("c","We planned to launch the regional delivery program in 2022."),doc("d","We launched the regional delivery program because costs increased in 2018.")]};
    expect(reconstructEventDates(other,[row]).get(row.id)?.kind).toBe("unresolved");
  });
  it("uses an exact role and organization, not a similar title or company",()=>{
    const job=moment("Operations Director at Example Works",{kind:"Career"});
    const mp={...sampleProfile,sources:[doc("a","Operations Director at Another Works | 2005 - 2008"),doc("b","Operations Director at Example Works | 2016 - 2020")]};
    expect(reconstructEventDates(mp,[job]).get(job.id)).toMatchObject({kind:"role-match",year:"2016",start:"2016",end:"2020"});
  });
  it("triangulates responsibility fragments to their own role period rather than the capture date",()=>{
    const first="Assist the ticket department with coordination of premium groups.";
    const second="Managed administrative records and prepared weekly reports.";
    const missing="Maintained professional image during daily activities.";
    const source=doc("s-career",[
      "## Employment History",
      "### Example Works",
      "- 2007-05 - 2009-08: ticket coordinator",
      "  - "+first,
      "### Northline Studio",
      "- 2012-10 - 2015-11: administrative assistant",
      "  - "+second,
      "## About",
      missing,
    ].join("\n"));
    const mp={...sampleProfile,sources:[source]};
    const rows=[moment(first,{id:"a",kind:"Work"}),moment(second,{id:"b",kind:"Work"}),moment(missing,{id:"c",kind:"Work"})];
    const result=reconstructEventDates(mp,rows);
    expect(result.get("a")).toMatchObject({kind:"role-context",start:"2007-05",end:"2009-08"});
    expect(result.get("b")).toMatchObject({kind:"role-context",start:"2012-10",end:"2015-11"});
    expect(dateLabel({...rows[0],dateResolution:result.get("a")})).toBe("May 2007 – Aug 2009 (estimated role period)");
    expect(result.get("c")).toMatchObject({kind:"unresolved",recordedOn:"2026-01-01"});
    expect(chartDate({...rows[2],dateResolution:result.get("c")})).toBe("");
    expect(dateLabel({...rows[2],dateResolution:result.get("c")})).toBe("Source captured Jan 1, 2026");
    expect(dateLabel({...rows[2],date:"Undated",period:"Unknown",dateResolution:result.get("c")})).toBe("Source captured Jan 1, 2026");
  });
  it("does not choose a role when the same duty is documented under conflicting time windows",()=>{
    const detail="Managed administrative records and prepared weekly reports.";
    const mp={...sampleProfile,sources:[doc("s-career",[
      "## Employment History","### Example Works","- 2007-05 - 2009-08: office assistant",detail,
      "### Northline Studio","- 2012-10 - 2015-11: office assistant",detail,
    ].join("\n"))]};
    const row=moment(detail,{kind:"Work"});
    expect(reconstructEventDates(mp,[row]).get(row.id)?.kind).toBe("conflict");
  });
  it("does not count duplicate URLs or reassign owner-only notes to public chronology",()=>{
    const a=doc("a","In 2019, we launched the regional delivery program.");
    const mp={...sampleProfile,sources:[a,{...a,id:"duplicate"},{...doc("private","In 2017, we launched the regional delivery program."),type:"meeting_notes" as const}]};
    expect(reconstructEventDates(mp,[moment(text)]).get("event")?.kind).toBe("source-linked");
    expect(buildLifeTrail(sampleProfile).find(r=>r.title==="Project Manager")?.date).toBe("");
  });
});
