import {createServerFn} from "@tanstack/react-start";
import {z} from "zod";
import {isValidLinkedInPhotoUrl,linkedinSlug,photoFromProfileHtml} from "./photo";

async function readPublic(url:string, image:boolean){
  const res=await fetch(url,{credentials:"omit",redirect:"manual",signal:AbortSignal.timeout(6500),
    headers:{"User-Agent":"AetherisMindprint/1.0 (+https://mindsteal.lovable.app)",Accept:image?"image/jpeg,image/png,image/webp":"text/html"}});
  const type=res.headers.get("content-type")?.split(";")[0].toLowerCase()??"";
  if(res.status!==200 || !res.body || !(image?/^image\/(jpeg|png|webp)$/.test(type):type==="text/html"))return null;
  const reader=res.body.getReader(), limit=image?1800000:320000;
  const bytes=new Uint8Array(limit);
  let n=0;
  try{
    while(n<limit){
      const {value,done}=await reader.read();
      if(done)break;
      if(n+value.length>limit && image)return null;
      const chunk=value.subarray(0,limit-n);
      bytes.set(chunk,n);n+=chunk.length;
    }
  } finally {await reader.cancel().catch(()=>{});}
  return {type,bytes:bytes.subarray(0,n)};
}

// No paid scraping fallback, cookies, redirects, search-by-name or proxy for arbitrary URLs.
export const portraitMetadata=createServerFn({method:"POST"})
  .inputValidator(d=>z.string().max(500).parse(d))
  .handler(async({data})=>{
    const {getGateUser}=await import("../gate.server");
    const slug=linkedinSlug(data);
    if(!slug || !(await getGateUser()) || process.env.MINDPRINT_FREE_LANES==="off")return null;
    const url="https://www.linkedin.com/in/"+slug;
    const page=await readPublic(url,false);
    if(!page)return null;
    const html=new TextDecoder().decode(page.bytes);
    if(!/<meta[^>]+(?:property|name)=["']og:url["']/i.test(html))return null;
    return photoFromProfileHtml(html,url)?.replace(/&amp;/g,"&")??null;
  });

async function encodedPhoto(url:string){
    const image=await readPublic(url,true);
    if(!image||image.bytes.length>=1800000)return null;
    let raw="";
    for(let i=0;i<image.bytes.length;i+=8192)raw+=String.fromCharCode(...image.bytes.subarray(i,i+8192));
    return "data:"+image.type+";base64,"+btoa(raw);
}

export const bioPortrait=createServerFn({method:"POST"})
  .inputValidator(d=>z.object({pages:z.array(z.string().max(700)).max(3),name:z.string().max(140),
    company:z.string().max(120),profile:z.string().max(500)}).parse(d))
  .handler(async({data})=>{
    const {getGateUser}=await import("../gate.server");
    if(!(await getGateUser())||process.env.MINDPRINT_FREE_LANES==="off")return null;
    const {eligibleDirectPage,fetchPublicHtml}=await import("./aetheris-internal-reader.server");
    const {namedPortrait}=await import("./portrait-bio");
    const results=await Promise.all(data.pages.map(async page=>{
      const safe=eligibleDirectPage(page);
      if(!safe)return null;
      const html=await fetchPublicHtml(safe);
      if(!html)return null;
      const image=namedPortrait(html,safe,data.name,data.company,data.profile);
      return image&&eligibleDirectPage(image);
    }));
    for(const url of results)if(url){
      const src=await encodedPhoto(url).catch(()=>null);
      if(src)return src;
    }
    return null;
  });

export const portraitPixels=createServerFn({method:"POST"})
  .inputValidator(d=>z.string().max(2400).parse(d))
  .handler(async({data})=>{
    const {getGateUser}=await import("../gate.server");
    if(!isValidLinkedInPhotoUrl(data)||!(await getGateUser()))return null;
    return encodedPhoto(data);
  });
