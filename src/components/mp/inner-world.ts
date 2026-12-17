import {matchQuotes,quoteBank} from "@/lib/mindprint/omni-coverage";
import type {Mindprint} from "@/lib/mindprint/types";
import {shorten} from "@/lib/mindprint/life-trail";

const cues = [
  ["Doubt","#ff9479",/\b(?:I|we)(?:['’]m|['’]re| am| are| was| were)? (?:not sure|unsure|hesitat\w*|doubt\w*|uncertain|worried|worry|afraid|concerned|questioned)\b/i,"What evidence could resolve this uncertainty?"],
  ["Feeling","#ff91bf",/\b(?:I|we)(?:['’]m|['’]re| am| are| was| were)? (?:feel|felt|proud|excited|grateful|frustrated|happy|angry|disappointed|love|loved|miss|enjoy|enjoyed|fear|sad|hopeful|relieved|thrilled|overwhelmed)\b/i,"What mattered in that moment?"],
  ["Idea","#71ffda",/\b(?:(?:I|we) (?:imagine|hope|want|propose|envision|would like|could|plan to)|my idea|what if)\b/i,"Which part of this idea could be tested first?"],
  ["Choice","#ffce81",/\b(?:I|we) (?:changed|chose|decided|rejected|stopped|left|started|chose to|built|selected|prioritized)\b/i,"Which constraint shaped the choice?"],
  ["Thought","#bda9ff",/\b(?:I|we) (?:think|believe|thought|learned|realized|consider|value|noticed|understand)\b/i,"What could change this perspective?"],
] as const;
export function innerWorld(mp:Mindprint){
  const bank=quoteBank(mp,Math.max(120,mp.evidence.length));
  const cards=bank.flatMap(q=>{
    const hits=cues.filter(([, ,re])=>q.voice&&re.test(q.text));
    const signals=hits.length?hits:[["Record","#92dfff",null,"What does this passage leave unexplained?"] as const];
    return signals.map(([signal,accent,re,question])=>{
      const cue=re?.exec(q.text)?.[0];
      const reason=signal==="Choice"&&q.text.match(/\bbecause\s+([^.!?]+)/i)?.[1];
      return {q,signal,accent,title:shorten(q.text,66),body:"",quote:q.text,source:q.name,url:q.url,
        label:[signal,q.voice?"Attributed words":"Source context",q.year].filter(Boolean).join(" · "),
        why:reason?"Stated reason — "+reason:cue?"Language cue — “"+cue+"”":undefined,question};
    });
  }).sort((a,b)=>Number(b.signal!=="Record")-Number(a.signal!=="Record"));
  function links(text:string){
    return matchQuotes(text,bank.filter(q=>q.text!==text&&!text.includes(q.text)&&!q.text.includes(text)),12)
      .filter(m=>new Set(m.shared).size>=2).slice(0,3)
      .map(({q,shared})=>({index:cards.findIndex(c=>c.q===q),terms:Array.from(new Set(shared)).slice(0,4).join(" · "),q}));
  }
  return {cards,links};
}
