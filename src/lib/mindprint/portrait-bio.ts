import {linkedInProfileSlug,normalizedPassage} from "./public-source-discovery";
import {usableCompany,usableProfessionalName} from "./research-attribution";

function attr(tag:string,key:string) {
  return new RegExp("\\s"+key+"\\s*=\\s*([\"'])(.*?)\\1","i").exec(tag)?.[2]?.replace(/&amp;/g,"&").trim()||"";
}
// Only an explicit portrait label on a corroborated profile can qualify.
// Never accept a generic Open Graph card, author initials or a company logo.
export function namedPortrait(html:string,page:string,name:string,company:string,profile:string):string|null {
  if(!usableProfessionalName(name))return null;
  const slug=linkedInProfileSlug(profile);
  const links=html.match(/<a\s[^>]{1,2000}>/gi)??[];
  const exact=slug && links.some(tag=>linkedInProfileSlug(attr(tag,"href"))===slug);
  const visible=normalizedPassage(html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi," ").replace(/<[^>]+>/g," ")).slice(0,6500);
  const target=normalizedPassage(name);
  const employer=normalizedPassage(company);
  const at=(" "+visible+" ").indexOf(" "+target+" ");
  if(!exact && (!usableCompany(company)||at<0||
      !(" "+visible.slice(Math.max(0,at-320),at+320)+" ").includes(" "+employer+" ")))return null;
  for(const tag of html.match(/<img\s[^>]{1,5000}>/gi)??[]){
    const alt=normalizedPassage(attr(tag,"alt").replace(/^(?:photo|portrait|headshot)(?: of)?\s+|\s+(?:portrait|headshot|profile photo)$/gi,""));
    if(alt!==target)continue;
    const src=attr(tag,"data-src")||attr(tag,"src");
    if(!src||/logo|placeholder|default-avatar|gravatar|\.svg/i.test(src))continue;
    try{
      const url=new URL(src,page);
      if(url.protocol==="https:"&&!url.username&&!url.password&&!url.port)return url.href;
    }catch{/* malformed publisher image */}
  }
  return null;
}
