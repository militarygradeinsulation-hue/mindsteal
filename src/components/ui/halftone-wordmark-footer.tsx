"use client";
import * as React from "react";
export type HalftonePreset="night"|"paper"|"ember"|"cobalt";
export interface HalftonePalette{background:string;ink:string;warm:string}
export interface FooterLink{label:string;href?:string}
export interface FooterColumn{title:string;links:FooterLink[]}
export interface HalftoneWordmarkFooterProps{
 wordmark?:string;label?:string;meta?:string;columns?:FooterColumn[];backToTop?:boolean;preset?:HalftonePreset;palette?:Partial<HalftonePalette>;
 dotGap?:number;radius?:number;crop?:number;grain?:number;interactive?:boolean;fontFamily?:string;fontWeight?:number;monoFamily?:string;height?:string;className?:string;
}
const PRESETS:Record<HalftonePreset,HalftonePalette>={
 night:{background:"#0c0c0b",ink:"#e9e4da",warm:"#e9762b"},
 paper:{background:"#efebe3",ink:"#17150f",warm:"#c2361c"},
 ember:{background:"#160a06",ink:"#f2c48c",warm:"#ff5a1f"},
 cobalt:{background:"#0d1b4d",ink:"#dfe7ff",warm:"#ffcd3c"},
};
export function hwfHex(hex:string){const m=/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());if(!m)return null;const h=m[1].length===3?[...m[1]].map(c=>c+c).join(""):m[1];return[parseInt(h.slice(0,2),16),parseInt(h.slice(2,4),16),parseInt(h.slice(4,6),16)];}
export function hwfRadius(coverage:number,gap:number){return Math.sqrt(Math.max(0,Math.min(1,coverage)))*gap*.56;}
export function hwfStep(x:number,y:number,vx:number,vy:number,hx:number,hy:number,px:number,py:number,r:number){
 const dx=x-px,dy=y-py,d2=dx*dx+dy*dy;if(r>0&&d2<r*r){const d=Math.sqrt(d2)+.001,f=(1-d/r)*2.6;vx+=(dx/d)*f;vy+=(dy/d)*f;}
 vx=(vx+(hx-x)*.05)*.84;vy=(vy+(hy-y)*.05)*.84;return[x+vx,y+vy,vx,vy];
}
export function hwfWarmth(x:number,y:number,hx:number,hy:number,span:number){return span>0?Math.min(1,Math.hypot(x-hx,y-hy)/span):0;}
export function hwfFitSize(measured:number,width:number){return measured>0?width/measured*100:0;}
const columnsDefault:FooterColumn[]=[
 {title:"Explore",links:[{label:"Qualify",href:"#qualification-rules-heading"},{label:"Golden Reports",href:"#public-examples-heading"},{label:"Packages",href:"#report-pricing-title"}]},
 {title:"Platforms",links:[{label:"Aetheris",href:"https://aetheris.technology/"},{label:"Ask Intros",href:"https://askintros.vip/"},{label:"Obsidian Vibe",href:"https://obsidianvibe.live/"}]},
 {title:"Connect",links:[{label:"Portfolio",href:"https://josephtoneymsbaibm.com/"},{label:"LinkedIn",href:"https://www.linkedin.com/in/thejosephtoney"}]},
];
const css=[
 ".hwf-root{position:relative;width:100%;overflow:hidden;isolation:isolate;background:var(--hwf-bg);color:var(--hwf-ink)}",
 ".hwf-root canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}",
 ".hwf-top{position:relative;z-index:1;display:grid;grid-template-columns:minmax(0,1.4fr) repeat(3,minmax(0,1fr));gap:20px;padding:clamp(22px,3.4vw,40px) clamp(20px,3.4vw,44px) 0;font:11px/1.9 var(--hwf-mono);letter-spacing:.13em;text-transform:uppercase}",
 ".hwf-brand strong{display:block;font-size:14px}.hwf-brand span{opacity:.5;font-size:10px}",
 ".hwf-col h3{font:inherit;opacity:.5}.hwf-col ul{list-style:none;margin:0;padding:0}",
 ".hwf-col a,.hwf-up{color:inherit;text-decoration:none;opacity:.78;background:none;border:0;padding:0;font:inherit;letter-spacing:inherit;text-transform:inherit;cursor:pointer}",
 ".hwf-col a:hover,.hwf-up:hover{text-decoration:underline;text-underline-offset:5px;opacity:1}",
 ".hwf-col a:focus-visible,.hwf-up:focus-visible{outline:2px solid currentColor;outline-offset:4px}",
 ".hwf-rule{position:relative;z-index:1;display:flex;justify-content:space-between;gap:18px;margin:24px clamp(20px,3.4vw,44px) 0;padding-top:12px;border-top:1px solid rgba(234,190,145,.25);font:10px var(--hwf-mono);letter-spacing:.13em;text-transform:uppercase}",
 ".hwf-sr{position:absolute;width:1px;height:1px;clip-path:inset(50%);overflow:hidden;white-space:nowrap}",
 "@media(max-width:720px){.hwf-top{grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}.hwf-brand{grid-column:1/-1}.hwf-rule{flex-wrap:wrap;margin-top:18px}}"
].join("");
export default function HalftoneWordmarkFooter({
 wordmark="mindprint",label="MINDPRINT / AETHERIS",meta="Business intelligence · Human intelligence",
 columns=columnsDefault,backToTop=true,preset="night",palette,dotGap=6,radius=80,crop=.2,grain=.5,interactive=true,
 fontFamily='"Arial Black",Impact,Arial,sans-serif',fontWeight=900,monoFamily='"JetBrains Mono",ui-monospace,monospace',
 height="440px",className=""
}:HalftoneWordmarkFooterProps){
 const colors={...PRESETS[preset],...palette};
 const root=React.useRef<HTMLElement>(null),canvas=React.useRef<HTMLCanvasElement>(null);
 const options=React.useRef({colors,dotGap,radius,crop,grain,interactive,fontFamily,fontWeight,wordmark});
 options.current={colors,dotGap,radius,crop,grain,interactive,fontFamily,fontWeight,wordmark};
 const key=[wordmark,dotGap,crop,grain,fontFamily,fontWeight,colors.background,colors.ink,colors.warm].join("|");
 React.useEffect(()=>{
 const el=root.current,cnv=canvas.current;if(!el||!cnv)return;
 const ctx=cnv.getContext("2d");if(!ctx)return;
 const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
 let w=1,h=1,dpr=1,px=-1e5,py=-1e5,raf=0,visible=true,ring={x:0,y:0,t:-1};
 let dots=new Float32Array(0),grainTile:HTMLCanvasElement|null=null;
 const ink=hwfHex(options.current.colors.ink)||[233,228,218],warm=hwfHex(options.current.colors.warm)||[233,118,43];
 const layout=()=>{
  const o=options.current,r=el.getBoundingClientRect();w=Math.max(1,Math.round(r.width));h=Math.max(1,Math.round(r.height));
  dpr=Math.min(window.devicePixelRatio||1,1.7);cnv.width=Math.round(w*dpr);cnv.height=Math.round(h*dpr);
  const mask=document.createElement("canvas");mask.width=w;mask.height=h;const m=mask.getContext("2d",{willReadFrequently:true});if(!m)return;
  m.font=o.fontWeight+" 100px "+o.fontFamily;const word=o.wordmark||" ",size=hwfFitSize(m.measureText(word).width,w*1.02);
  m.font=o.fontWeight+" "+size+"px "+o.fontFamily;const bbox=m.measureText(word),cap=bbox.actualBoundingBoxAscent||size*.72;
  m.fillStyle="#000";m.textBaseline="alphabetic";m.fillText(word,(w-bbox.width)/2,h+cap*Math.max(0,Math.min(.6,o.crop)));
  const img=m.getImageData(0,0,w,h).data,gap=Math.max(3,o.dotGap),tmp:number[]=[];
  for(let gy=0;gy<Math.ceil(h/gap);gy++)for(let gx=0;gx<Math.ceil(w/gap);gx++){
   let sum=0;for(let sy=0;sy<3;sy++)for(let sx=0;sx<3;sx++){
    const x=Math.min(w-1,Math.floor(gx*gap+(sx+.5)*gap/3)),y=Math.min(h-1,Math.floor(gy*gap+(sy+.5)*gap/3));
    sum+=img[(y*w+x)*4+3];
   }
   const cov=sum/(9*255);if(cov<.06)continue;
   const hx=gx*gap+gap/2,hy=gy*gap+gap/2;tmp.push(hx,hy,0,0,hx,hy,hwfRadius(cov,gap));
  }
  dots=new Float32Array(tmp);grainTile=document.createElement("canvas");grainTile.width=128;grainTile.height=128;
  const g=grainTile.getContext("2d");if(g){const img=g.createImageData(128,128);for(let i=0;i<img.data.length;i+=4){const v=Math.random()*255;img.data[i]=img.data[i+1]=img.data[i+2]=v;img.data[i+3]=Math.random()<.5?0:255;}g.putImageData(img,0,0);}
 };
 const draw=(now:number)=>{
  const o=options.current;ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle=o.colors.background;ctx.fillRect(0,0,w,h);
  const range=o.interactive&&!reduced?Math.max(0,o.radius):0,age=ring.t<0?1e9:now-ring.t;
  let moving=false;
  for(let j=0;j<dots.length;j+=7){
   const hx=dots[j+4],hy=dots[j+5];let x=dots[j],y=dots[j+1],vx=dots[j+2],vy=dots[j+3];
   if(!reduced){
    if(age<900){const dx=hx-ring.x,dy=hy-ring.y,d=Math.hypot(dx,dy)+.001,band=1-Math.min(1,Math.abs(d-age*.9)/26);if(band>0){const f=band*3.2*(1-age/900);vx+=(dx/d)*f;vy+=(dy/d)*f;}}
    [x,y,vx,vy]=hwfStep(x,y,vx,vy,hx,hy,px,py,range);
    if(Math.abs(vx)+Math.abs(vy)>.02||Math.abs(x-hx)+Math.abs(y-hy)>.05)moving=true;
    else{x=hx;y=hy;vx=0;vy=0;}
    dots[j]=x;dots[j+1]=y;dots[j+2]=vx;dots[j+3]=vy;
   }
   const k=hwfWarmth(x,y,hx,hy,28);
   ctx.fillStyle=k>.02?"rgb("+[0,1,2].map(i=>Math.round(ink[i]+(warm[i]-ink[i])*k)).join(",")+")":o.colors.ink;
   ctx.beginPath();ctx.arc(x,y,dots[j+6],0,Math.PI*2);ctx.fill();
  }
  if(grainTile&&o.grain>0){ctx.globalAlpha=Math.min(1,o.grain)*.08;ctx.globalCompositeOperation="overlay";const p=ctx.createPattern(grainTile,"repeat");if(p){ctx.fillStyle=p;ctx.fillRect(0,0,w,h);}ctx.globalAlpha=1;ctx.globalCompositeOperation="source-over";}
  return moving||age<900||px>-1e4;
 };
 const loop=(now:number)=>{raf=0;if(!visible)return;if(draw(now))raf=requestAnimationFrame(loop);};
 const wake=()=>{if(!raf&&visible)raf=requestAnimationFrame(loop);};
 const position=(e:PointerEvent)=>{const b=el.getBoundingClientRect();return[e.clientX-b.left,e.clientY-b.top];};
 const move=(e:PointerEvent)=>{if(!options.current.interactive)return;[px,py]=position(e);wake();};
 const leave=()=>{px=-1e5;py=-1e5;wake();};
 const down=(e:PointerEvent)=>{if(!options.current.interactive||reduced||(e.target as HTMLElement).closest("a,button"))return;const [x,y]=position(e);ring={x,y,t:performance.now()};wake();};
 layout();draw(performance.now());el.addEventListener("pointermove",move);el.addEventListener("pointerleave",leave);el.addEventListener("pointerdown",down);
 const ro=new ResizeObserver(()=>{layout();wake();});ro.observe(el);
 const io=new IntersectionObserver(entries=>{visible=entries[0]?.isIntersecting??true;if(visible)wake();else{cancelAnimationFrame(raf);raf=0;}});io.observe(el);
 let alive=true;void document.fonts?.ready.then(()=>{if(alive){layout();wake();}});
 return()=>{alive=false;cancelAnimationFrame(raf);ro.disconnect();io.disconnect();el.removeEventListener("pointermove",move);el.removeEventListener("pointerleave",leave);el.removeEventListener("pointerdown",down);};
 },[key]);
 return <footer ref={root} className={"hwf-root "+className} style={{height,"--hwf-bg":colors.background,"--hwf-ink":colors.ink,"--hwf-mono":monoFamily} as React.CSSProperties}>
  <style>{css}</style><canvas ref={canvas} aria-hidden="true"/><span className="hwf-sr">{wordmark}</span>
  <div className="hwf-top"><div className="hwf-brand"><strong>{label}</strong><span>{meta}</span></div>
   {columns.map(col=><nav className="hwf-col" key={col.title} aria-label={col.title}><h3>{col.title}</h3><ul>{col.links.map(link=><li key={link.label}><a href={link.href||"#"}>{link.label}</a></li>)}</ul></nav>)}
  </div>
  <div className="hwf-rule"><span>© 2026 Aetheris Technology</span>{backToTop&&<button type="button" className="hwf-up" onClick={()=>window.scrollTo({top:0,behavior:"smooth"})}>Back to top ↑</button>}</div>
 </footer>;
}
