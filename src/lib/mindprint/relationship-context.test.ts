import { describe, expect, it } from "vitest";
import { comparePeople, relevantPairs, type PersonContext } from "./relationship-context";
const a: PersonContext={id:"a",name:"Alex Example",company:"Example Studio",passages:[],capabilities:[{key:"engineering",label:"Engineering",quote:{text:"Alex Example led software development.",source:"Biography",url:"https://example.org/alex"}}]};
const b: PersonContext={id:"b",name:"Casey Sample",company:"Other Studio",passages:[],capabilities:[{key:"marketing",label:"Marketing",quote:{text:"Casey Sample led marketing strategy.",source:"Biography",url:"https://example.org/casey"}}]};
describe("relationship context",()=>{
  it("separates potential complementary work from actual relationships",()=>{
    const pair=comparePeople(a,b,[]);
    expect(pair.recorded).toEqual([]);
    expect(pair.documented).toEqual([]);
    expect(pair.opportunities[0].title).toBe("Product positioning");
    expect(pair.opportunities[0].a.quote).toEqual(a.capabilities[0].quote);
    expect(pair.opportunities[0].b.quote).toEqual(b.capabilities[0].quote);
  });
  it("requires names, a collaboration statement and linked source for published references",()=>{
    const quote={text:"Alex Example collaborated with Casey Sample on a software release.",source:"Project article",url:"https://example.org/project"};
    const profile={...a,passages:[quote,{...quote,text:"Alex Example and Casey Sample attended the event."},{...quote,url:undefined}]};
    expect(comparePeople(profile,b,[]).documented).toEqual([quote]);
    expect(comparePeople(profile,{...b,name:a.name},[]).documented).toEqual([]);
  });
  it("does not recommend a person without supported common ground",()=>{
    const c={id:"c",name:"Taylor Person",company:"Different",capabilities:[],passages:[]};
    expect(relevantPairs(a,[a,b,c],[]).map(p=>p.b.id)).toEqual(["b"]);
  });
});