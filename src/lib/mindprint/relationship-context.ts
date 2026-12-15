import type { Mindprint, Relationship } from "./types";
import { isAttributedSpeech, isIdentityBoundSource, isSubstantivePassage, normalizedText } from "./facts-only";
import { splitSentences } from "./extract";

export type ContextQuote = { text: string; source: string; url?: string };
export type Capability = { key: string; label: string; quote: ContextQuote };
export type PersonContext = { id: string; name: string; company: string; capabilities: Capability[]; passages: ContextQuote[] };
export type PairContext = {
  a: PersonContext; b: PersonContext;
  recorded: Relationship[];
  documented: ContextQuote[];
  shared: { label: string; a: ContextQuote; b: ContextQuote }[];
  opportunities: { title: string; explanation: string; a: Capability; b: Capability; question: string }[];
};

const capabilities = [
  ["engineering", "Engineering and product development", /\b(?:software engineer|software development|product development|engineering design|develop(?:ed|ing) software|built (?:an? |the )?(?:application|platform|software)|system integration)\b/i],
  ["marketing", "Marketing and audience development", /\b(?:marketing strategy|marketing campaigns|content marketing|brand strategy|audience development|digital marketing|demand generation|led marketing)\b/i],
  ["sales", "Sales and business development", /\b(?:business development|sales strategy|sales leadership|lead generation|customer acquisition|sales pipeline|account management)\b/i],
  ["operations", "Operations and delivery", /\b(?:operations management|project management|project delivery|managed projects|managed operations|supply chain|process improvement|workflow implementation)\b/i],
  ["finance", "Finance and investment", /\b(?:financial planning|financial modeling|investment management|private equity|venture capital|capital allocation|financial analysis|chief financial officer)\b/i],
  ["people", "Talent and team development", /\b(?:talent acquisition|human resources|leadership development|employee training|team development|recruitment strategy|executive coaching)\b/i],
  ["design", "Design and customer experience", /\b(?:architectural design|design strategy|user experience|ux design|customer experience|product design|design research)\b/i],
  ["analytics", "Research and analytics", /\b(?:data analysis|data analytics|market research|business intelligence|forecasting|statistical analysis|research methodology)\b/i],
] as const;
const collaborations: [string,string,string,string][] = [
  ["engineering","marketing","Product positioning","Translate product capabilities into customer-facing messaging."],
  ["engineering","sales","Customer discovery and product development","Compare customer needs with technical delivery options."],
  ["engineering","operations","Implementation planning","Coordinate technical development with delivery processes."],
  ["design","engineering","Product and design integration","Compare user or design requirements with implementation options."],
  ["analytics","marketing","Campaign measurement","Combine research and measurement with audience development."],
  ["analytics","sales","Commercial research","Use research and sales experience to evaluate customer segments."],
  ["finance","operations","Project economics","Compare project delivery requirements with financial planning."],
  ["people","operations","Team development and delivery","Combine talent development with operational implementation."],
  ["marketing","sales","Go-to-market coordination","Align audience development with sales activity."],
];
const cleanCompany = (name: string) => {
  const n = (name || "").trim();
  return n && !/^(?:linkedin|beach lover|unknown|n\/a|none|company not provided|not provided|self employed|self-employed|freelance)$/i.test(n) ? n : "";
};
const escaped = (name: string) => name.replace(/[.*+?^$}{()|[\]\\]/g, "\\$&");
const exactName = (name: string, text: string) => name.trim().split(/\s+/).length >= 2 &&
  new RegExp("(?:^|[^\\p{L}\\p{N}])" + escaped(name.trim()).replace(/\s+/g, "\\s+") + "(?:$|[^\\p{L}\\p{N}])","iu").test(text);
const directVerb = /\b(?:co-founded|co-authored|co-hosted|worked with|collaborated with|partnered with|introduced (?:to|by)|served alongside|jointly (?:founded|published|developed|led))\b/i;
const excluded = /\b(?:diagnos\w*|medical|religio\w*|politic\w*|sexual|ethnic\w*|trauma|home address|phone number|personal email)\b/i;

export function personContext(mp: Mindprint): PersonContext {
  const passages: ContextQuote[] = [];
  const seen = new Set<string>();
  const caps = new Map<string,Capability>();
  for (const src of mp.sources.filter(s => isIdentityBoundSource(s, mp))) {
    for (const text of splitSentences(src.text).slice(0, 200)) {
      const key = normalizedText(text);
      if (!isSubstantivePassage(text) || excluded.test(text) || seen.has(key)) continue;
      // Attribute capability only where the person is explicitly named, or
      // the passage is a verified personal contribution/identity-bound bio.
      const personal = exactName(mp.subject.name,text) ||
        (src.type === "linkedin_post" && isAttributedSpeech(src,mp) && /^\s*I\b/i.test(text)) ||
        (src.type === "company_bio" && exactName(mp.subject.name,src.text.slice(0,500)));
      const quote = { text, source: src.name, url: src.url };
      seen.add(key);
      passages.push(quote);
      if (!personal) continue;
      for (const [key,label,re] of capabilities) {
        if (!caps.has(key) && re.test(text)) caps.set(key,{key,label,quote});
      }
    }
  }
  return {id:mp.id,name:mp.subject.name,company:cleanCompany(mp.subject.company),capabilities:[...caps.values()],passages};
}

export function comparePeople(a: PersonContext, b: PersonContext, rels: Relationship[]): PairContext {
  const recorded = rels.filter(r => (r.fromId === "p:"+a.id && r.toId === "p:"+b.id) || (r.fromId === "p:"+b.id && r.toId === "p:"+a.id));
  const documented = normalizedText(a.name) === normalizedText(b.name) ? [] : [...new Map([...a.passages,...b.passages].filter(q =>
    !!q.url && exactName(a.name,q.text) && exactName(b.name,q.text) && directVerb.test(q.text))
    .map(q=>[normalizedText(q.text),q])).values()].slice(0,4);
  const shared = a.capabilities.flatMap(c => {
    const other = b.capabilities.find(x=>x.key===c.key);
    return other ? [{label:c.label,a:c.quote,b:other.quote}] : [];
  });
  const opportunities: PairContext["opportunities"] = [];
  for (const [left,right,title,explanation] of collaborations) {
    const x=a.capabilities.find(c=>c.key===left), y=b.capabilities.find(c=>c.key===right);
    const reverseX=a.capabilities.find(c=>c.key===right), reverseY=b.capabilities.find(c=>c.key===left);
    const pair=x&&y?[x,y]:reverseX&&reverseY?[reverseX,reverseY]:null;
    if (!pair) continue;
    opportunities.push({title,explanation,a:pair[0],b:pair[1],question:"Do you have an active project where these two capabilities would be useful together?"});
  }
  return {a,b,recorded,documented,shared,opportunities};
}
export function relevantPairs(person: PersonContext, people: PersonContext[], rels: Relationship[]): PairContext[] {
  const priority = (p:PairContext) => p.recorded.filter(r=>r.status==="confirmed").length*1000 + p.documented.length*100 + p.recorded.length*50 + p.opportunities.length*5 + p.shared.length + (p.a.company && normalizedText(p.a.company) === normalizedText(p.b.company) ? 2 : 0);
  return people.filter(p=>p.id!==person.id).map(p=>comparePeople(person,p,rels)).filter(p=>priority(p)>0)
    .sort((a,b)=>priority(b)-priority(a)||a.b.name.localeCompare(b.b.name));
}
