import {useEffect,useRef,useState} from "react";
import {useServerFn} from "@tanstack/react-start";
import {portraitPixels} from "@/lib/mindprint/portrait-auto.functions";
import {fitPortrait} from "./portrait-mesh";
import type {mindWorld} from "./mind-world";

type Engine=ReturnType<typeof mindWorld>;
export function PortraitVisor({src,world,enter,skip}:{src:string;world:Engine;enter:()=>void;skip:()=>void}){
  const read=useServerFn(portraitPixels);
  const [status,setStatus]=useState("Building a 3D portrait…");
  const [zoom,setZoom]=useState(0);
  const yaw=useRef(-.18),depth=useRef(0),pointers=useRef(new Map<number,[number,number]>());
  const frame=useRef(0);
  useEffect(()=>{
    const abort=new AbortController();
    async function build(){
      try{
        const raw=src.startsWith("data:image/")?src:await read({data:src});
        if(!raw||abort.signal.aborted)throw Error("offline");
        const fit=await fitPortrait(raw,abort.signal);
        if(abort.signal.aborted)return;
        world.portrait(fit);setStatus("");
      }catch(e){
        if(!abort.signal.aborted)setStatus(e instanceof Error&&e.message==="single"?
          "A single clear face is needed for 3D.":"3D fitting unavailable. The brain view is ready.");
      }
    }
    void build();
    return ()=>{abort.abort();cancelAnimationFrame(frame.current);world.closePortrait()};
  },[src,world,read]);
  function change(n:number){
    const value=Math.max(0,Math.min(1,n));
    depth.current=value;setZoom(value);
    world.adjustFace(yaw.current,value);
    if(value>=1)enter();
  }
  function dive(){
    if(status||matchMedia("(prefers-reduced-motion: reduce)").matches){enter();return}
    cancelAnimationFrame(frame.current);
    const start=performance.now(),from=depth.current;
    function update(now:number){
      const f=Math.min(1,(now-start)/1750);
      change(from+(1-from)*f*f*(3-2*f));
      if(f<1)frame.current=requestAnimationFrame(update);
    }
    frame.current=requestAnimationFrame(update);
  }
  const span=()=>{const [a,b]=Array.from(pointers.current.values());return b?Math.hypot(a[0]-b[0],a[1]-b[1]):0};
  return <div className="portrait-visor">
    <div className="portrait-drag" onPointerDown={e=>{
      cancelAnimationFrame(frame.current);e.currentTarget.setPointerCapture(e.pointerId);
      pointers.current.set(e.pointerId,[e.clientX,e.clientY]);
    }} onPointerMove={e=>{
      const prev=pointers.current.get(e.pointerId);
      if(!prev||status)return;
      const old=span();pointers.current.set(e.pointerId,[e.clientX,e.clientY]);
      if(old)change(depth.current+(span()-old)/310);
      else {yaw.current=Math.max(-1.32,Math.min(1.32,yaw.current+(e.clientX-prev[0])*.009));change(depth.current)}
    }} onLostPointerCapture={e=>{pointers.current.delete(e.pointerId)}} onWheel={e=>{
      if(!status){cancelAnimationFrame(frame.current);change(depth.current-e.deltaY*.001)}
    }}>
      {status&&<><img src={src} alt="Profile portrait" referrerPolicy="no-referrer"/><strong role="status">{status}</strong></>}
    </div>
    <div className="portrait-deck">
      <small>Approximate portrait · Illustrative brain</small>
      {!status&&<><span>Drag to turn · Pinch or scroll to enter</span>
        <input aria-label="Zoom through portrait into brain" type="range" min={0} max={100} value={Math.round(zoom*100)} onChange={e=>{cancelAnimationFrame(frame.current);change(+e.target.value/100)}}/></>}
      <div><button onClick={skip}>World</button> <button onClick={dive}>Enter brain →</button></div>
    </div>
  </div>
}
