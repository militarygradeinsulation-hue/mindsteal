import { generateAnatomicalBrainNetwork } from "@/lib/mindprint/brain-network/brainGeometry";

export type Portal = {title:string; preview:string; count:number; color:string};
type Point = [number,number,number];
const tau=Math.PI*2;
const clamp=(a:number,b:number,c:number)=>Math.min(c,Math.max(a,b));
export function atrium(canvas:HTMLCanvasElement, portals:Portal[], seed:number, select:(i:number)=>void){
  const ctx=canvas.getContext("2d")!;
  const brain=generateAnatomicalBrainNetwork(1);
  const camera={x:0,z:7,yaw:0,pitch:0};
  let goal:typeof camera|null=null;
  const keys=new Set<string>();
  const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  let w=0,h=0,f=0,frame=0,then=0,clock=0,paused=reduced,dirty=true;
  const resize=()=>{
    const d=Math.min(devicePixelRatio,1.6);
    w=canvas.clientWidth;h=canvas.clientHeight;f=Math.min(w*.92,h*.87);
    canvas.width=w*d;canvas.height=h*d;ctx.setTransform(d,0,0,d,0,0);dirty=true;
  };
  const ro=new ResizeObserver(resize);ro.observe(canvas);resize();
  const angles=portals.map((_,i)=>[.52,-.52,1.55,-1.55,2.59,-2.59][i]);
  const polar=(a:number,r:number,y:number):Point=>[Math.sin(a)*r,y,-Math.cos(a)*r];
  const focus=(i:number)=>{
    keys.clear();
    const a=angles[i]??0;
    const [x,,z]=polar(a,4.65,0);
    goal=i<0?{x:0,z:7,yaw:0,pitch:0}:{x,z,yaw:a,pitch:0};
    if(reduced)Object.assign(camera,goal);
    dirty=true;
  };
  let random=seed||1;
  const rand=()=>((random=Math.imul(random,1664525)+1013904223>>>0)/4294967296);
  const stars=Array.from({length:850},()=>polar(rand()*tau,22+rand()*22,rand()*28-3));
  const ring=(r:number,y:number,n=96)=>Array.from({length:n+1},(_,i)=>polar(tau*i/n,r,y));
  const floor=[1.7,1.76,2,2.08,3,4,5,6,7,8,8.8,8.85,9].map(r=>ring(r,-2));
  const ceiling=[2.25,2.4,4,6,8,9].map(r=>ring(r,6.7-r*r*.04));
  const ribs=Array.from({length:48},(_,i)=>[polar(i*tau/48,9,-2),...Array.from({length:19},(_,j)=>polar(i*tau/48,9-j*.47,6.7-(9-j*.47)**2*.04))]);
  const targets:{x:number;y:number;rx:number;ry:number;i:number}[]=[];
  function draw(){
    const cy=Math.cos(camera.yaw),sy=Math.sin(camera.yaw);
    const horizon=h*.49+camera.pitch*f;
    function project([x,y,z]:Point){
      x-=camera.x;z-=camera.z;
      const depth=x*sy-z*cy;
      if(depth<.18)return null;
      return {x:w/2+(x*cy+z*sy)*f/depth,y:horizon-y*f/depth,s:f/depth};
    }
    function line(points:Point[],color:string,width=1){
      ctx.beginPath();let pen=false;
      for(const q of points){const p=project(q);if(!p){pen=false;continue}
        if(pen)ctx.lineTo(p.x,p.y);else ctx.moveTo(p.x,p.y);pen=true}
      ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
    }
    function glow(x:number,y:number,r:number,color:string){
      const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,"transparent");
      ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
    }
    const bg=ctx.createLinearGradient(0,0,0,h);
    ["#02050d","#09172a","#16324a","#06101e","#020612"].forEach((c,i)=>bg.addColorStop(i*.25,c));
    ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
    ctx.fillStyle="#d4f7ff99";
    for(const q of stars){const p=project(q);if(p)ctx.fillRect(p.x,p.y,1.25,1.25)}
    for(const [i,r] of ribs.entries()){
      line(r,i%4?"#64a6ca35":"#ffd19899",i%4?.8:1.8);
      line([r[0],polar(i*tau/48,1.7,-2)],"#7bceff2b");
    }
    ceiling.forEach((c,i)=>line(c,i<2?"#ffe7b5":"#61cbe969",i===0?3:1));
    floor.forEach((r,i)=>line(r,i===1||i===10?"#f8c789cc":"#68dcff65",i===1?3:1));
    for(let j=0;j<120;j++)line([polar(j*tau/120,2,-2),polar(j*tau/120,j%5?2.09:2.22,-2)],"#d2edff99");
    targets.length=0;
    const center=project([0,0,0]);
    const cards=angles.map((a,i)=>({a,i,p:project(polar(a,8.3,.2))})).filter(v=>v.p).sort((a,b)=>a.p!.s-b.p!.s);
    function panel({p,i,a}:typeof cards[number]){
      if(!p||p.x< -200||p.x>w+200)return;
      const item=portals[i],c=item.color;
      const size=clamp(p.s*3.65,100,Math.min(300,w*.73));
      const height=size*.54;
      const y=clamp(p.y,height/2+16,h-height/2-20);
      const x=p.x;
      const base=project(polar(a,8.3,-2));
      if(base){glow(base.x,base.y,size*.75,c+"40");line([polar(a,8.3,-2),polar(a,8.3,0)],c,1.4)}
      glow(x,y,size*.86,c+"36");
      ctx.save();ctx.translate(x,y);ctx.scale(size/240,size/240);
      ctx.fillStyle="#04101eef";ctx.strokeStyle=c;ctx.lineWidth=1.4;
      ctx.beginPath();ctx.roundRect(-120,-65,240,130,8);ctx.fill();ctx.stroke();
      ctx.fillStyle=c;ctx.fillRect(-100,-65,50,3);
      ctx.font="bold 12px monospace";ctx.fillText("0"+(i+1)+"   /   "+item.count+" RECORDS",-101,-37);
      ctx.fillStyle="#fff9ed";ctx.font="24px Georgia";ctx.fillText(item.title,-101,-4,210);
      ctx.font="15px sans-serif";ctx.fillStyle="#c4d7e8";
      ctx.fillText(item.preview.slice(0,28)+(item.preview.length>28?"…":""),-101,22,206);
      ctx.fillStyle=c;for(let j=0;j<38;j++)ctx.fillRect(-100+5.3*j,49,2,-(2+Math.abs(Math.sin(j*seed*.0001+i+clock))*Math.min(13,item.count+2)));
      ctx.restore();targets.push({x,y,rx:size/2,ry:height/2,i});
    }
    cards.filter(v=>!center||v.p!.s<center.s).forEach(panel);
    if(center&&center.s<w*2){
      const r=center.s*1.45,angle=clock*.135+.7,co=Math.cos(angle),si=Math.sin(angle);
      glow(center.x,center.y,r*1.95,"#46c9ff65");
      const transform=(v:Float32Array,j:number):Point=>[v[j]*co-v[j+2]*si,v[j+1]+.09*Math.sin(clock),v[j]*si+v[j+2]*co];
      ctx.globalCompositeOperation="lighter";
      const wires=brain.coreLinePositions;
      ctx.beginPath();
      for(let j=0;j<wires.length;j+=12){
        const a=project(transform(wires,j)),b=project(transform(wires,j+3));
        if(a&&b){ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y)}
      }
      ctx.strokeStyle="#bdeaff59";ctx.lineWidth=.7;ctx.stroke();
      const pts=brain.surfacePositions;
      for(let j=0;j<pts.length;j+=3){
        const p=project(transform(pts,j));if(!p)continue;
        const lit=Math.sin(clock*2+j*.013+seed%71)>.965;
        ctx.fillStyle=lit?"#ffb462":"#d4f6ffac";
        const s=clamp(p.s*.012,.75,3)*(lit?1.9:1);ctx.fillRect(p.x,p.y,s,s);
      }
      for(const [i,a] of angles.entries()){
        const v=portals[i];if(!v.count)continue;
        const path=Array.from({length:49},(_,j)=>polar(a+.15*Math.sin(j/48*Math.PI),1.12+j*.148,.12-1.7*Math.sin(Math.PI*j/48)));
        line(path,v.color+"88",1.4);
        const p=project(path[Math.floor((clock*.21+i*.31)%1*48)]);
        if(p){glow(p.x,p.y,13,v.color);ctx.fillStyle="white";ctx.fillRect(p.x-2,p.y-2,4,4)}
      }
      ctx.globalCompositeOperation="source-over";
      targets.push({x:center.x,y:center.y,rx:r,ry:r*.83,i:2});
    }
    cards.filter(v=>center&&v.p!.s>=center.s).forEach(panel);
  }
  function tick(time:number){
    frame=requestAnimationFrame(tick);
    const dt=Math.min(.06,(time-then)/1000);
    if(document.hidden||dt<.031||(!dirty&&!goal&&!keys.size&&paused))return;
    then=time;if(!paused)clock+=dt;
    if(goal){
      const k=1-Math.exp(-dt*5);
      const delta=goal.yaw-camera.yaw;
      camera.yaw+=Math.atan2(Math.sin(delta),Math.cos(delta))*k;
      camera.x+=(goal.x-camera.x)*k;camera.z+=(goal.z-camera.z)*k;camera.pitch*=1-k;
      if(Math.hypot(camera.x-goal.x,camera.z-goal.z,Math.sin(delta/2),camera.pitch)<.008){Object.assign(camera,goal);goal=null}
    }
    const held=(k:string)=>Number(keys.has(k));
    camera.yaw+=(held("arrowright")-held("arrowleft"))*dt*1.6;
    if(keys.size)walk((held("w")+held("arrowup")-held("s")-held("arrowdown"))*dt*3.5,(held("d")-held("a"))*dt*3.5);
    draw();dirty=false;
  }
  function walk(d:number,side=0){
    goal=null;dirty=true;
    const a=camera.yaw;
    const x=camera.x+d*Math.sin(a)+side*Math.cos(a),z=camera.z-d*Math.cos(a)+side*Math.sin(a);
    const len=Math.hypot(x,z);
    if(len>1.86&&len<8){camera.x=x;camera.z=z}
  }
  let drag:{x:number;y:number;distance:number}|undefined;
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,distance:0};canvas.focus()};
  canvas.onpointermove=e=>{
    if(!drag)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    drag={x:e.clientX,y:e.clientY,distance:drag.distance+Math.hypot(dx,dy)};
    goal=null;dirty=true;camera.yaw-=dx*.005;camera.pitch=clamp(camera.pitch+dy/f,-.42,.42);
  };
  canvas.onpointercancel=()=>{drag=undefined};
  canvas.onpointerup=e=>{
    if(drag&&drag.distance<7){
      const rect=canvas.getBoundingClientRect();
      const t=targets.slice().reverse().find(v=>Math.abs(v.x-e.clientX+rect.left)<v.rx&&Math.abs(v.y-e.clientY+rect.top)<v.ry);
      if(t)select(t.i);
    }
    drag=undefined;
  };
  canvas.onwheel=e=>{e.preventDefault();walk(clamp(-e.deltaY*.005,-.55,.55))};
  canvas.onkeydown=e=>{const k=e.key.toLowerCase();if(/^(w|a|s|d|arrowleft|arrowright|arrowup|arrowdown)$/.test(k)){e.preventDefault();goal=null;keys.add(k)}};
  canvas.onkeyup=e=>{keys.delete(e.key.toLowerCase())};
  canvas.onblur=()=>keys.clear();
  frame=requestAnimationFrame(tick);
  return {focus,hold:(k:string)=>{goal=null;keys.add(k)},release:()=>keys.clear(),pause:(v:boolean)=>{paused=v;dirty=true},
    dispose:()=>{ro.disconnect();cancelAnimationFrame(frame);canvas.onwheel=canvas.onkeydown=canvas.onkeyup=canvas.onblur=canvas.onpointerdown=canvas.onpointermove=canvas.onpointerup=canvas.onpointercancel=null}};
}
