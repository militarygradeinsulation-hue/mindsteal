"use client";
import * as React from "react";
import { ArrowRight, Sparkles } from "lucide-react";
import LiquidMetalShader from "@/components/ui/liquid-metal-shader";

export interface LiquidMetalButtonProps {
 label?: string;
 onClick?: () => void;
 viewMode?: "text" | "icon";
 href?: string;
 className?: string;
 disabled?: boolean;
 icon?: React.ReactNode;
 /** Optional accessible label, especially important for icon mode. */
 ariaLabel?: string;
}
export function LiquidMetalButton({label="Get Started",onClick,viewMode="text",href,className="",disabled=false,icon,ariaLabel}:LiquidMetalButtonProps){
 const [hovered,setHovered]=React.useState(false);
 const [pressed,setPressed]=React.useState(false);
 const [ripple,setRipple]=React.useState<{x:number;y:number;id:number}|null>(null);
 const id=React.useRef(0);
 const timer=React.useRef<ReturnType<typeof setTimeout>|null>(null);
 React.useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current);},[]);
 const activation=(e:React.MouseEvent<HTMLElement>)=>{
  const rect=e.currentTarget.getBoundingClientRect();
  setRipple({x:e.clientX-rect.left,y:e.clientY-rect.top,id:++id.current});
  if(timer.current)clearTimeout(timer.current);
  timer.current=setTimeout(()=>setRipple(null),600);
  if(onClick)onClick();
 };
 const shared={
  "aria-label":ariaLabel||label,
  "aria-disabled":disabled||undefined,
  onMouseEnter:()=>setHovered(true),
  onMouseLeave:()=>{setHovered(false);setPressed(false);},
  onPointerDown:()=>setPressed(true),
  onPointerUp:()=>setPressed(false),
  className:"lmb-control relative isolate inline-flex min-h-12 min-w-12 max-w-full items-center justify-center overflow-hidden rounded-full border border-[#d5b69c]/70 bg-[#0d0e13] px-6 py-3 text-sm font-semibold text-white shadow-[0_6px_22px_rgba(0,0,0,.35)] transition-transform duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#f4c4a3] "+(pressed?"scale-[.98]":hovered?"-translate-y-0.5":"")+" "+(disabled?"pointer-events-none opacity-50 ":"")+className,
 };
 const contents=<>
   <LiquidMetalShader interactive={false} metalColor="#9ea9c2" highlightColor="#fff0db" baseColor="#11121a" distortion={0.53} scale={1.35} speed={hovered?.72:.34} pixelRatio={1.1} className="pointer-events-none absolute inset-0 opacity-75"/>
   <span aria-hidden="true" className="pointer-events-none absolute inset-[2px] rounded-full border border-white/15 shadow-[inset_0_0_18px_rgba(8,8,12,.8)]"/>
   {ripple&&<span key={ripple.id} aria-hidden="true" className="lmb-ripple pointer-events-none absolute h-7 w-7 rounded-full border border-white/70" style={{left:ripple.x,top:ripple.y}}/>}
   <span className="relative z-10 inline-flex items-center justify-center gap-2 whitespace-normal text-center font-mono text-xs font-bold uppercase tracking-[.08em] text-white drop-shadow-[0_2px_4px_rgba(0,0,0,.9)]">{viewMode==="icon"?(icon??<Sparkles size={18}/>):<>{label}{icon??<ArrowRight size={16}/>}</>}</span>
   <style>{"@keyframes lmb-shock{0%{transform:translate(-50%,-50%) scale(0);opacity:.9}100%{transform:translate(-50%,-50%) scale(7);opacity:0}}.lmb-ripple{animation:lmb-shock .6s ease-out forwards}@media(prefers-reduced-motion:reduce){.lmb-ripple{animation:none;display:none}.lmb-control{transition:none}}"}</style>
 </>;
 if(href&&!disabled)return <a {...shared} href={href} onClick={activation}>{contents}</a>;
 return <button {...shared} type="button" disabled={disabled} onClick={activation}>{contents}</button>;
}
export default LiquidMetalButton;
