import {isIdentityBoundSource} from "@/lib/mindprint/facts-only";
import {useEffect} from "react";
import {useServerFn} from "@tanstack/react-start";
import {getState,getSyncedVaultOwner,setState,useCloudSyncStatus} from "@/lib/mindprint/store";
import {isValidLinkedInPhotoUrl,linkedinSlug} from "@/lib/mindprint/photo";
import {bioPortrait,portraitMetadata,portraitPixels} from "@/lib/mindprint/portrait-auto.functions";
import {processPortrait} from "@/lib/mindprint/portrait";
import type {Mindprint} from "@/lib/mindprint/types";

const tried=new Map<string,number>();
let running=false;
export function savedPhoto(m:Mindprint) {
  const slug=linkedinSlug(m.subject.linkedinUrl||"");
  if(!slug)return;
  for(const s of m.sources) {
    if(s.observationType!=="observed"||linkedinSlug(s.url||"")!==slug)continue;
    const head=s.text.slice(0,4000);
    const url=head.match(/(?:profile (?:picture|photo|image)|avatar|photoUrl|!\[[^\]\n]{0,80}\])[^/\n]{0,25}(https:\/\/media\.licdn\.com\/dms\/image\/[^\s)"'<>]+)/i)?.[1]?.replace(/&amp;/g,"&");
    if(url&&isValidLinkedInPhotoUrl(url))return url;
  }
  return undefined;
}
export function useAutomaticPortrait(focus?:string,library=false){
  const bio=useServerFn(bioPortrait);
  const {phase}=useCloudSyncStatus(),lookup=useServerFn(portraitMetadata),pixels=useServerFn(portraitPixels);
  useEffect(()=>{
    if(phase!=="saved"||(!focus&&!library))return;
    const owner=getSyncedVaultOwner();
    if(!owner)return;
    let stopped=false;
    let timer:ReturnType<typeof setTimeout>;
    async function tick(){
      if(stopped||owner!==getSyncedVaultOwner())return;
      if(running||document.hidden||!navigator.onLine){timer=setTimeout(tick,3000);return}
      for(const mp of getState().mindprints){
        if(mp.demo||(focus&&focus!==mp.id)||mp.subject.photoSource==="uploaded"||mp.subject.photoOptOut)continue;
        const slug=linkedinSlug(mp.subject.linkedinUrl||"");
        const pages=mp.sources.filter(s=>s.observationType==="observed" && !!s.url && s.url.length<=700 &&
          !linkedinSlug(s.url)&&isIdentityBoundSource(s,mp)&&/^https:\/\//i.test(s.url))
          .sort((a,b)=>Number(/bio|member|team|profile|speaker|about/i.test(b.url!))-Number(/bio|member|team|profile|speaker|about/i.test(a.url!)))
          .slice(0,3).map(s=>s.url!);
        if(!slug&&!pages.length)continue;
        const old=mp.subject.photoUrl;
        if(old&&!isValidLinkedInPhotoUrl(old))continue;
        const key="mp-portrait-v1:"+owner+":"+mp.id+":"+slug;
        if(!tried.has(key))try{tried.set(key,Number(localStorage.getItem(key))||0)}catch{}
        if((tried.get(key)||0)>Date.now())continue;
        running=true;
        try{
          const saved=old||savedPhoto(mp);
          let src=saved?await pixels({data:saved}).catch(()=>null):null;
          if(!src&&slug){
            const url=await lookup({data:mp.subject.linkedinUrl!}).catch(()=>null);
            if(url&&url!==saved)src=await pixels({data:url}).catch(()=>null);
          }
          const fromProfile=!!src;
          if(!src&&pages.length)src=await bio({data:{pages,name:mp.subject.name,company:mp.subject.company||"",profile:mp.subject.linkedinUrl||""}});
          if(!src)return;
          const blob=await (await fetch(src)).blob();
          const photoUrl=await processPortrait(new File([blob],"profile",{type:blob.type}));
          const current=getState().mindprints.find(m=>m.id===mp.id);
          if(!current||owner!==getSyncedVaultOwner()||current.subject.photoOptOut||
            current.subject.photoUrl!==old||current.subject.name!==mp.subject.name||current.subject.company!==mp.subject.company||
            linkedinSlug(current.subject.linkedinUrl||"")!==slug)return;
          setState(s=>({...s,mindprints:s.mindprints.map(m=>m===current?
            {...m,updatedAt:new Date().toISOString(),subject:{...m.subject,photoUrl,photoSource:fromProfile?"linkedin_public" as const:"public_bio" as const}}:m)}));
        }catch{/* inaccessible public photo: keep the previous thumbnail */}
        finally{
          running=false;
          const next=Date.now()+86400000;
          tried.set(key,next);
          try{localStorage.setItem(key,String(next))}catch{}
          if(!stopped)timer=setTimeout(tick,15000);
        }
        return;
      }
    }
    timer=setTimeout(tick,focus?350:2800);
    return ()=>{stopped=true;clearTimeout(timer)};
  },[phase,focus,library,lookup,pixels,bio]);
}
