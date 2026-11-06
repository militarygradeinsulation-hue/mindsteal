import { randomUUID } from "node:crypto";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
const db=()=> (supabaseAdmin as any).from("mindprint_package_orders");
const offers={company:"Company Scan",mindprint:"Mindprint",both:"Company Scan + Mindprint"} as const;
const schema=z.object({package:z.enum(["company","mindprint","both"]),name:z.string().min(2).max(120),email:z.string().email(),companyUrl:z.string().optional(),linkedinUrl:z.string().optional()});
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
const base=()=>{try{const u=new URL(process.env.PUBLIC_APP_URL||"https://mindsteal.lovable.app");return u.protocol==="https:"?u.origin:"https://mindsteal.lovable.app";}catch{return "https://mindsteal.lovable.app";}};
async function stripe(path:string,body?:URLSearchParams){const r=await fetch("https://api.stripe.com/v1/"+path,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+process.env.STRIPE_SECRET_KEY,...(body?{"Content-Type":"application/x-www-form-urlencoded"}:{})},body,signal:AbortSignal.timeout(15000)});const d=await r.json();if(!r.ok)throw Error(d.error?.message||"Stripe unavailable");return d;}
export async function packageConfig(){return json({ready:!!(process.env.STRIPE_SECRET_KEY&&process.env.STRIPE_WEBHOOK_SECRET),amount:20000});}
export async function packageCheckout(req:Request){
 if(!process.env.STRIPE_SECRET_KEY||!process.env.STRIPE_WEBHOOK_SECRET)return json({error:"Checkout not configured. No payment taken."},503);
 let raw:unknown;try{raw=await req.json();}catch{return json({error:"Invalid input"},400);}
 const parsed=schema.safeParse(raw);if(!parsed.success)return json({error:"Enter a valid name, email and package."},422);
 const v=parsed.data;
 if(v.package!=="mindprint"&&!/^https:\/\//i.test(v.companyUrl||""))return json({error:"Company URL required"},422);
 if(v.package!=="company"&&!v.linkedinUrl?.trim())return json({error:"Profile reference required"},422);
 const id=randomUUID();
 const ins=await db().insert({id,package_key:v.package,buyer_name:v.name,email:v.email,company_url:v.companyUrl||"",linkedin_url:v.linkedinUrl||"",amount_cents:20000,status:"initiated"});
 if(ins.error)return json({error:"Orders unavailable. No payment taken."},503);
 try{
 const p=new URLSearchParams();p.set("mode","payment");p.set("payment_method_types[0]","card");p.set("success_url",base()+"/?package_checkout={CHECKOUT_SESSION_ID}#package-checkout");p.set("cancel_url",base()+"/#package-checkout");p.set("client_reference_id",id);p.set("customer_email",v.email);p.set("metadata[order_id]",id);p.set("metadata[package]",v.package);p.set("line_items[0][price_data][currency]","usd");p.set("line_items[0][price_data][unit_amount]","20000");p.set("line_items[0][price_data][product_data][name]",offers[v.package]);p.set("line_items[0][quantity]","1");
 const session=await stripe("checkout/sessions",p);
 if(!session.id||!session.url||!/^https:\/\/checkout\.stripe\.com\//.test(session.url))throw Error("Invalid checkout");
 const update=await db().update({stripe_session_id:session.id,status:"checkout"}).eq("id",id);
 if(update.error){await stripe("checkout/sessions/"+encodeURIComponent(session.id)+"/expire",new URLSearchParams()).catch(()=>{});throw Error("Unable to record checkout");}
 return json({checkoutUrl:session.url});
 }catch(e){console.error("package checkout",e);return json({error:"Checkout unavailable. No payment taken."},503);}
}
async function reconcile(id:string){
 const s=await stripe("checkout/sessions/"+encodeURIComponent(id));
 if(!z.string().uuid().safeParse(s.client_reference_id).success||!Object.keys(offers).includes(s.metadata?.package))throw Error("Invalid order");
 const r=await db().select("id,package_key,amount_cents,stripe_session_id,status").eq("id",s.client_reference_id).maybeSingle();const o=r.data;
 if(r.error||!o||o.stripe_session_id!==s.id||o.package_key!==s.metadata.package||o.amount_cents!==20000||s.amount_total!==20000||s.currency!=="usd"||s.mode!=="payment")throw Error("Order mismatch");
 if(s.payment_status!=="paid")return "pending";
 if(o.status!=="paid"){const u=await db().update({status:"paid",paid_at:new Date().toISOString(),stripe_payment_id:s.payment_intent||null}).eq("id",o.id).eq("stripe_session_id",s.id);if(u.error)throw u.error;}
 return "paid";
}
async function signatureOk(body:string,header:string){
 const secret=process.env.STRIPE_WEBHOOK_SECRET;if(!secret)return false;
 const parts=header.split(","),timestamp=parts.find(x=>x.trim().startsWith("t="))?.trim().slice(2),sigs=parts.filter(x=>x.trim().startsWith("v1=")).map(x=>x.trim().slice(3));
 if(!timestamp||!/^\d+$/.test(timestamp)||Math.abs(Date.now()/1000-Number(timestamp))>300)return false;
 const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const bytes=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(timestamp+"."+body));const expected=[...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,"0")).join("");
 return sigs.some(sig=>sig.length===expected.length&&[...expected].reduce((a,c,i)=>a|(c.charCodeAt(0)^sig.charCodeAt(i)),0)===0);
}
export async function packageWebhook(req:Request){
 const raw=await req.text();if(raw.length>100000)return json({error:"Too large"},413);
 if(!await signatureOk(raw,req.headers.get("stripe-signature")||""))return json({error:"Invalid signature"},400);
 let event:any;try{event=JSON.parse(raw);}catch{return json({error:"Invalid payload"},400);}
 if(!["checkout.session.completed","checkout.session.async_payment_succeeded"].includes(event.type))return json({received:true});
 try{return json({received:true,status:await reconcile(event.data?.object?.id)});}catch(e){console.error(e);return json({error:"Payment reconciliation failed"},503);}
}
export async function packageStatus(req:Request){
 const id=new URL(req.url).searchParams.get("session_id")||"";
 if(!/^cs_(test|live)_[a-zA-Z0-9]{12,}$/.test(id))return json({error:"Invalid session"},422);
 try{return json({status:await reconcile(id)});}catch{return json({error:"Payment verification unavailable"},503);}
}
