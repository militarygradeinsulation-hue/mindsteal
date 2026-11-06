import type { Mindprint } from "./types";
import type { SalesStrategy } from "./sell-to-them";

export type LinkedInDraftStatus = "draft" | "approved" | "sent_manually" | "archived";
export interface LinkedInConversationDraft {
  id: string; mindprintId: string; recipientName: string; linkedinUrl: string;
  incomingMessage: string; conversationContext: string; text: string;
  status: LinkedInDraftStatus; createdAt: string; updatedAt: string;
  approvedAt?: string; sentAt?: string;
}
export const linkedInProfileUrl = (url?:string) => {
  if (!url) return "";
  try {
    const u=new URL(url);
    return u.protocol==="https:" && /(^|\.)linkedin\.com$/i.test(u.hostname) && /^\/(in|pub)\//.test(u.pathname) ? u.href : "";
  } catch { return ""; }
};
const clip=(v:string,n=400)=>v.replace(/\s+/g," ").trim().slice(0,n);
export function prepareLinkedInReply(mp:Mindprint, strategy:SalesStrategy, incoming:string, context:string):string {
  const message=clip(incoming,1000);
  const combined=(message+" "+context).toLowerCase();
  const proof=strategy.supportingEvidence[0];
  const greeting=mp.subject.name.split(/\s+/)[0] || "there";
  const objection=/already|don't need|not interested|no thanks|automation|software|tool/.test(combined);
  const meeting=/meet|call|schedule|calendar|time to talk/.test(combined);
  const cost=/price|cost|budget|fee|how much/.test(combined);
  if (!message) return "";
  if (meeting) return `That works, ${greeting}. I'd rather spend the time on the actual problem than another generic introduction. Send me a couple of times that work and the specific issue you want to examine. I'll come prepared.`;
  if (cost) return `Fair question. I'm not going to throw out a number without knowing the scope. First we establish what needs investigating, what evidence exists and what a useful outcome looks like. Then I can give you a defined price instead of guessing.`;
  if (objection) return `That's the point I'm making. Most companies don't need another system. They need to understand why the systems they already have aren't producing the outcome they expected. I'm not assuming that's happening in your business. I'd rather establish whether there's a real problem before recommending anything.`;
  if (/thank|appreciat|great|helpful/.test(combined)) return `Appreciate it, ${greeting}. The part I keep coming back to is what happens between a decision and the actual work. That's where a lot of good plans fall apart. If there's a specific example worth examining, I'd rather work from that than make assumptions.`;
  return `Here's how I look at it, ${greeting}. The visible problem usually isn't the whole problem. You have to trace the decisions, handoffs and consequences before you know what to fix. ${proof ? `Your public material references ${clip(proof.excerpt,120)}. I wouldn't treat that as evidence of a current problem without checking.` : "I don't have enough evidence to claim that's an issue in your operation."} That's where I'd start.`;
}
export const needsManualReview = "Drafts are suggestions based on limited context. Verify facts, recipient identity and tone before approving. Approval never sends a LinkedIn message.";
