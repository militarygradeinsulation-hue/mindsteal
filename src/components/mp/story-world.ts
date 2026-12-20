const scenes=[
  ["Summit",["mountain","hiking","climbing","skiing","trail","outdoors","expedition","travel"]],
  ["Skyline",["real estate","lease","investment","commercial","construction","banking","finance","property","venture","buildings","business"]],
  ["Observatory",["research","physics","science","engineering","software","technology","analysis","data","code","machine learning"]],
  ["Grove",["gardening","forest","education","students","teaching","community","volunteer","conservation","mentoring","care"]],
  ["Amphitheater",["stage","concert","music","performance","theater","podcast","baseball","sports","stadium","film","artist","audience"]]
] as const;

export function signature(text:string){
  let n=2166136261;
  for(const c of text)n=Math.imul(n^c.charCodeAt(0),16777619);
  return n>>>0;
}

// A visual interpretation of recurring source language. Never added to evidence.
export function storyWorld(id:string, passages:string[], primary:string, secondary:string){
  const key=signature(id);
  const samples=[...new Set(passages.filter(Boolean).map(s=>s.toLowerCase().replace(/[^a-z0-9]+/g," ").trim()).filter(Boolean))].sort();
  const scores=scenes.map(([,words],i)=>{
    const hits=words.map(word=>samples.reduce((n,line)=>n+Number((" "+line+" ").includes(" "+word+" ")),0));
    return {i,score:hits.reduce((s,h)=>s+Math.min(4,h),0),terms:words.filter((_,k)=>hits[k])};
  }).sort((a,b)=>b.score-a.score||signature(id+a.i)-signature(id+b.i));
  const strongest=scores[0];
  const kind=strongest.score?strongest.i:key%scenes.length;
  const seed=signature([id,primary,secondary,...samples].join("|"));
  const pace=.74+(signature(primary+id)%45)/100+(samples.length%7)*.02;
  const base=65.406*2**((signature(id+secondary)%14)/12);
  const interval=[1.5,1.2599,1.4983,1.1892,1.3348][kind];
  return {key,kind,seed,pace,name:scenes[kind][0],terms:strongest.terms.slice(0,3),
    chord:[base,base+.31+pace*.15,base*interval,base*(2+(seed%4)*.25)]};
}

export type StoryWorld=ReturnType<typeof storyWorld>;
