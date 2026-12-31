/** Tells Aetheris Command about a paid order. Buyer contact only: no scan subject, profile or report text leaves MindPrint. */
export type PurchaseEvent = { orderId: string; email: string; tier: string };

export async function sendPurchaseToCommand(order: PurchaseEvent): Promise<boolean> {
  const secret = process.env["COMMAND_INTAKE_SECRET"];
  if (!secret || secret.length < 32) return false;
  try {
    const raw = JSON.stringify({
      source: "mindprint", kind: "mindprint.purchase", key: "order:" + order.orderId,
      title: "MindPrint " + order.tier + " report purchased", email: order.email,
      summary: "A buyer paid for a MindPrint " + order.tier + " report. The report is delivered by MindPrint. Confirm the buyer received it.",
    });
    const timestamp = String(Date.now());
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const bytes = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(timestamp + "." + raw)));
    const signature = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    const res = await fetch("https://aetheriscommand.lovable.app/api/aetheris-systems", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(4000),
      headers: { "Content-Type": "application/json", "x-aetheris-timestamp": timestamp, "x-aetheris-signature": signature }, body: raw,
    });
    return res.ok;
  } catch {
    return false;
  }
}

export type SignalLeadStatus = "queued" | "delivered" | "limited" | "review" | "completed" | "failed";
export async function sendSignalLeadToCommand(event:{id:string;email:string;status:SignalLeadStatus;followUpConsent:boolean}):Promise<boolean>{
  const secret=process.env["COMMAND_INTAKE_SECRET"];
  if(!secret||secret.length<32)return false;
  try{
    const raw=JSON.stringify({source:"mindprint",kind:"signal.lead",key:"signal-mindprint:"+event.id,
      title:"Mindprint · Signal Capture",email:event.email,status:event.status,followUpConsent:event.followUpConsent,
      summary:"Verified email; private Mindprint requested. Follow-up requires the recorded opt-in."});
    const timestamp=String(Date.now()),enc=new TextEncoder();
    const key=await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
    const bytes=new Uint8Array(await crypto.subtle.sign("HMAC",key,enc.encode(timestamp+"."+raw)));
    const signature=Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
    const response=await fetch("https://aetheriscommand.lovable.app/api/aetheris-systems",{method:"POST",redirect:"error",
      signal:AbortSignal.timeout(4000),headers:{"Content-Type":"application/json","x-aetheris-timestamp":timestamp,"x-aetheris-signature":signature},body:raw});
    return response.ok;
  }catch{return false;}
}
