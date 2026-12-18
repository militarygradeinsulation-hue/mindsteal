export type RecordKind = "Bluesky" | "Mentions" | "Hacker News" | "Publications"
export type Candidate = { url:string; label:string; text:string; date:string; caption:string; context:boolean }
type Post = {uri:string; author:{did:string;handle:string}; record:{text?:string;createdAt?:string;reply?:unknown;embed?:{images?:{alt:string}[];media?:{images?:{alt:string}[]}}}}
const clean = (s = "") => s.replace(/<[^>]*>/g," ").replace(/&#x27;/g,"'").replace(/&quot;/g,'"').replace(/&amp;/g,"&").replace(/\s+/g," ").trim().slice(0,6000)
const normalize = (s:string) => s.toLowerCase().normalize("NFKD").replace(/\p{M}/gu,"").replace(/[^\p{L}\p{N}]+/gu," ").trim()
export function socialRows(posts:Post[], did:string, name:string):Candidate[] {
  return posts.flatMap(p=>{
    if (!p?.author?.did || !p.record || (did && p.author.did!==did)) return []
    const [scheme,,owner,collection,id] = p.uri.split("/")
    if(scheme!=="at:" || owner!==p.author.did || collection!=="app.bsky.feed.post" || !/^[\w.-]+$/.test(id)) return []
    const text=clean(p.record.text)
    if(!did && !(" "+normalize(text)+" ").includes(" "+normalize(name)+" ")) return []
    const embed=p.record.embed
    const caption=(embed?.images??embed?.media?.images??[]).map(i=>clean(i.alt)).filter(Boolean).join(" · ").slice(0,1600)
    if(!caption && !text) return []
    return [{url:"https://bsky.app/profile/"+encodeURIComponent(owner)+"/post/"+id,label:(did?"":"Mention by " )+"@"+p.author.handle+(p.record.reply?" · reply":" · post"),date:p.record.createdAt?.slice(0,10)??"",text,caption,context:!did}]
  })
}
export async function records(kind:RecordKind, query:string, cursor="", request:typeof fetch=fetch) {
  const read=async <T>(url:string):Promise<T>=>{
    const response=await request(url,{credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(12000)})
    if(!response.ok) throw Error(String(response.status))
    return response.json()
  }
  const q=encodeURIComponent(query.trim())
  const page=Number(cursor)||0
  let rows:Candidate[]=[]
  let next=""
  if(kind==="Publications"){
    type Work={DOI:string; title?:string[];author?:{given?:string;family?:string}[];published?:{"date-parts"?:number[][]};abstract?:string;type:string}
    const {message}=await read<{message:{items:Work[]}}>("https://api.crossref.org/works?query.author="+q+"&rows=25&offset="+page*25)
    const parts=normalize(query).split(" ")
    for(const w of message.items){
      const author=w.author?.find(a=>normalize(a.family||"")===parts.at(-1)&&normalize(a.given||"").split(" ")[0]===parts[0])
      if(!author || !/^10\.\d+\/\S+$/.test(w.DOI)) continue
      rows.push({url:"https://doi.org/"+w.DOI,label:w.type+" · "+author.given+" "+author.family,date:String(w.published?.["date-parts"]?.[0]?.[0]??""),text:clean(w.title?.[0])+" "+clean(w.abstract),caption:"",context:true})
    }
    if(message.items.length===25 && page<399) next=String(page+1)
  } else if(kind==="Hacker News"){
    type Item={author:string;objectID:string;created_at:string;comment_text?:string;story_text?:string;title?:string}
    const data=await read<{hits:Item[];nbPages:number}>("https://hn.algolia.com/api/v1/search_by_date?tags=author_"+q+"&hitsPerPage=50&page="+page)
    for(const h of data.hits){
      const text=clean(h.comment_text||h.story_text||h.title)
      if(h.author!==query || !text || !/^\d+$/.test(h.objectID)) continue
      rows.push({url:"https://news.ycombinator.com/item?id="+h.objectID,label:h.author+(h.comment_text?" · comment":" · story"),text,date:h.created_at.slice(0,10),caption:"",context:false})
    }
    if(page+1<data.nbPages) next=String(page+1)
  } else {
    const api="https://public.api.bsky.app/xrpc/"
    const tail="&limit=50"+(cursor?"&cursor="+encodeURIComponent(cursor):"")
    if(kind==="Mentions"){
      const data=await read<{posts:Post[];cursor?:string}>(api+"app.bsky.feed.searchPosts?q=%22"+q+"%22"+tail)
      rows=socialRows(data.posts,"",query)
      next=data.cursor||""
    }else{
      const {did}=await read<{did:string}>(api+"com.atproto.identity.resolveHandle?handle="+q)
      if(!/^did:[a-z]+:[\w.:%-]+$/.test(did)) throw Error("Invalid account")
      const data=await read<{feed:{post:Post}[];cursor?:string}>(api+"app.bsky.feed.getAuthorFeed?filter=posts_with_replies&actor="+encodeURIComponent(did)+tail)
      rows=socialRows(data.feed.map(i=>i.post),did,query)
      next=data.cursor||""
    }
  }
  return {rows,next:next===cursor?"":next}
}