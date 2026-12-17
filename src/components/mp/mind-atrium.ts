import {livingCortex} from "./living-cortex";
import { generateAnatomicalBrainNetwork } from "@/lib/mindprint/brain-network/brainGeometry";

export type Portal = {title:string; preview:string; count:number; color:string};
type Point = [number,number,number];
const tau=Math.PI*2;
const clamp=(a:number,b:number,c:number)=>Math.min(c,Math.max(a,b));
export function atrium(canvas:HTMLCanvasElement, portals:Portal[], seed:number, select:(i:number,record?:number)=>void){
  const ctx=canvas.getContext("2d")!;
  const brain=generateAnatomicalBrainNetwork(1);
  const camera={x:0,z:7,yaw:0,pitch:0};
  let goal:typeof camera|null=null;
  let gallery=-1,at=0,records:{title:string;label:string;date?:string;accent?:string;signal?:string}[]=[];
  const keys=new Set<string>();
  const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  let w=0,h=0,f=0,frame=0,then=0,clock=0,paused=reduced,dirty=true;
  let anatomy=true,birth=-1,beat=0;
  const cortex=livingCortex(()=>{dirty=true});
  const resize=()=>{
    const d=Math.min(devicePixelRatio,1.6);
    w=canvas.clientWidth;h=canvas.clientHeight;f=Math.min(w*.92,h*.87);
    canvas.width=w*d;canvas.height=h*d;ctx.setTransform(d,0,0,d,0,0);dirty=true;
  };
  const ro=new ResizeObserver(resize);ro.observe(canvas);resize();
  const angles=portals.map((_,i)=>[.89,-.89,1.93,-1.93,2.83,-2.83][i]);
  const polar=(a:number,r:number,y:number):Point=>[Math.sin(a)*r,y,-Math.cos(a)*r];
  const focus=(i:number)=>{
    keys.clear();
    const a=angles[i]??0;
    const [x,,z]=polar(a,4.65,0);
    goal=i===6?{x:0,z:5.65,yaw:0,pitch:0}:i<0?{x:0,z:7,yaw:0,pitch:0}:{x,z,yaw:a,pitch:0};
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
  const targets:{x:number;y:number;rx:number;ry:number;i:number;record?:number}[]=[];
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
    for(let j=0;j<160;j++){
      const a=j*2.39996+seed%29;
      const p=project(polar(a,2.3+(j%16)*.37,((clock*.27+j*.657)%5)-2));
      if(p&&p.x>=0&&p.x<w&&p.y>=0&&p.y<h){
        ctx.fillStyle=portals[j%6].color+"80";
        const r=clamp(p.s*.017,.6,2.4);
        ctx.fillRect(p.x,p.y,r,r);
      }
    }
    const cards=angles.map((a,i)=>({a,i,p:project(polar(a,8.3,.2))})).filter(v=>v.p).sort((a,b)=>a.p!.s-b.p!.s);
    function panel({p,i,a}:typeof cards[number]){
      if(gallery===6||!p||p.x< -200||p.x>w+200)return;
      const item=portals[i],c=item.color;
      const active=i===gallery&&records.length>0;
      const shown=active?records[at]:undefined;
      const size=clamp(p.s*4.2,Math.min(140,w*.39),Math.min(310,w*.76,h*1.22));
      if(p.x<size*.28||p.x>w-size*.28)return;
      const height=size*.54;
      const behind=center&&p.s<center.s&&Math.abs(p.x-center.x)<center.s*2+size*.5;
      const y=clamp(behind?center.y-center.s*1.95-height*.55:p.y,height/2+12,h-height/2-14);
      if(behind&&y+height*.5>center.y-center.s*1.6)return;
      const x=clamp(p.x,size*.5+8,w-size*.5-8);
      const base=project(polar(a,8.3,-2));
      if(base){glow(base.x,base.y,size*.75,c+"40");line([polar(a,8.3,-2),polar(a,8.3,0)],c,1.4)}
      glow(x,y,size*.86,c+"36");
      ctx.save();ctx.translate(x,y);ctx.scale(size/240,size/240);
      ctx.fillStyle="#04101eef";ctx.strokeStyle=c;ctx.lineWidth=1.4;
      ctx.beginPath();ctx.roundRect(-120,-65,240,130,8);ctx.fill();ctx.stroke();
      ctx.fillStyle=c;ctx.fillRect(-100,-65,50,3);
      ctx.font="bold 12px monospace";ctx.fillText(shown?(shown.date||"0"+(i+1))+"   /   "+(at+1)+" OF "+records.length:"0"+(i+1)+"   /   "+item.count+" RECORDS",-101,-37);
      ctx.fillStyle="#fff9ed";ctx.font="24px Georgia";ctx.fillText(item.title,-101,-4,210);
      ctx.font="15px sans-serif";ctx.fillStyle="#c4d7e8";
      ctx.fillText((shown?.title||item.preview).slice(0,28)+((shown?.title||item.preview).length>28?"…":""),-101,22,206);
      ctx.fillStyle=c;for(let j=0;j<38;j++)ctx.fillRect(-100+5.3*j,49,2,-(2+Math.abs(Math.sin(j*seed*.0001+i+clock))*Math.min(13,item.count+2)));
      ctx.restore();targets.push({x,y,rx:size/2,ry:height/2,i,record:active?(at+1)%records.length:undefined});
      if(active&&records.length>1&&Math.abs(x-w/2)<w*.18){
        const limit=Math.min(4,Math.floor((w-size-12)/144));
        const spacing=Math.min(118,(w-size-16)/Math.max(2,limit*2));
        const extent=Math.max(1,limit);
        for(let n=-extent;n<=extent;n++){
          const j=at+n;
          if(!n||j<0||j>=records.length)continue;
          const entry=records[j];
          const px=x+Math.sign(n)*(size/2+spacing*(Math.abs(n)-.5));
          const py=y+Math.sin(n*1.6+clock*.55)*Math.min(35,h*.08);
          if(px<16||px>w-16)continue;
          ctx.strokeStyle=c+"88";ctx.lineWidth=1.2;ctx.beginPath();
          ctx.moveTo(x+Math.sign(n)*size*.5,y);ctx.quadraticCurveTo(px,y+45,px,py);ctx.stroke();
          glow(px,py,28,c+"88");
          ctx.beginPath();ctx.arc(px,py,14,0,tau);ctx.fillStyle="#061a28";ctx.fill();ctx.strokeStyle=c;ctx.stroke();
          ctx.save();ctx.textAlign="center";ctx.fillStyle="#fff";ctx.font="bold 12px monospace";
          ctx.fillText(n>0?"→":"←",px,py+4);
          if(spacing>70){
            ctx.fillStyle=c;ctx.fillText(entry.date||String(j+1).padStart(2,"0"),px,py-22,spacing-5);
            ctx.fillStyle="#f4f9ff";ctx.font="12px sans-serif";
            ctx.fillText(entry.title.slice(0,16)+(entry.title.length>16?"…":""),px,py+31,spacing-3);
          }
          ctx.restore();targets.push({x:px,y:py,rx:Math.max(20,spacing*.48),ry:37,i,record:j});
        }
      }
    }

    if(center&&center.s<w*2){
      const r=center.s*1.65,angle=clock*.135+.48-camera.yaw,co=Math.cos(angle),si=Math.sin(angle);
      glow(center.x,center.y,r*1.95,"#46c9ff65");
      const active=records[at],color=active?.accent||portals[gallery]?.color||"#ffb469";
      const progress=paused?1:birth<0?0:clamp((clock-birth)/1.8,0,1);
      const solid=anatomy&&cortex.paint(ctx,center.x,center.y,center.s,angle,clock,color,seed%13+at*2.4,progress);
      if(solid&&birth<0)birth=clock;
      canvas.dataset.surface=solid?"cortex":"network";
      ctx.globalAlpha=solid?1-progress*.96:1;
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
      ctx.globalAlpha=1;
      for(const [i,a] of angles.entries()){
        const v=portals[i];if(!v.count)continue;
        const path=Array.from({length:49},(_,j)=>polar(a+.15*Math.sin(j/48*Math.PI),1.12+j*.148,.12-1.7*Math.sin(Math.PI*j/48)));
        line(path,v.color+"88",1.4);
        const p=project(path[Math.floor((clock*.21+i*.31)%1*48)]);
        if(p){glow(p.x,p.y,13,v.color);ctx.fillStyle="white";ctx.fillRect(p.x-2,p.y-2,4,4)}
      }
      ctx.globalCompositeOperation="source-over";
      targets.push({x:center.x,y:center.y,rx:r,ry:r*.83,i:6,record:gallery===6&&records.length?(at+1)%records.length:undefined});
      if(gallery===6&&active){
        const seen=new Set<string>();
        for(let n=0;n<records.length&&seen.size<(w<570?3:5);n++){
          const j=(at+n)%records.length,row=records[j],name=row.signal||"Record";
          if(seen.has(name))continue;
          const k=seen.size;seen.add(name);
          const x=k===0?center.x:center.x+(k%2?-1:1)*Math.min(w*.35,r*1.53);
          const y=k===0?Math.max(25,center.y-r*1.22):center.y+(k<3?-.28:.5)*r+Math.sin(clock+k)*5;
          const c=row.accent||color;
          const sx=center.x+Math.sin(j+seed)*.55*r,sy=center.y+Math.cos(j*4)*.38*r;
          ctx.save();ctx.strokeStyle=c+"99";ctx.beginPath();ctx.moveTo(sx,sy);ctx.lineTo(x,y);ctx.stroke();
          const t=paused?.55:((clock-beat)*.65+k*.3)%1;
          glow(sx+(x-sx)*t,sy+(y-sy)*t,13,c);
          glow(sx,sy,22+10*Math.sin(clock*3),c);
          ctx.fillStyle=k?"#081826ef":c;ctx.beginPath();ctx.roundRect(x-46,y-17,92,34,17);ctx.fill();ctx.stroke();
          ctx.textAlign="center";ctx.font="bold 12px monospace";ctx.fillStyle=k?c:"#080e17";ctx.fillText(name.toUpperCase(),x,y+4);ctx.restore();
          targets.push({x,y,rx:46,ry:18,i:6,record:k?j:(at+1)%records.length});
        }
      }
    }
    cards.forEach(panel);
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
      // Travel around the plinth rather than through the anatomical mesh.
      const bearing=Math.atan2(camera.x,-camera.z);
      const diff=Math.atan2(goal.x,-goal.z)-bearing;
      const turn=bearing+Math.atan2(Math.sin(diff),Math.cos(diff))*k;
      const radius=Math.hypot(camera.x,camera.z)*(1-k)+Math.hypot(goal.x,goal.z)*k;
      camera.x=Math.sin(turn)*radius;camera.z=-Math.cos(turn)*radius;camera.pitch*=1-k;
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
      if(t)select(t.i,t.record);
    }
    drag=undefined;
  };
  canvas.onwheel=e=>{e.preventDefault();walk(clamp(-e.deltaY*.005,-.55,.55))};
  canvas.onkeydown=e=>{const k=e.key.toLowerCase();if(/^(w|a|s|d|arrowleft|arrowright|arrowup|arrowdown)$/.test(k)){e.preventDefault();goal=null;keys.add(k)}};
  canvas.onkeyup=e=>{keys.delete(e.key.toLowerCase())};
  canvas.onblur=()=>keys.clear();
  frame=requestAnimationFrame(tick);
  return {focus,surface:(on:boolean)=>{anatomy=on;dirty=true},show:(i:number,list:typeof records,index:number)=>{
      beat=clock;gallery=i;records=list;at=index;dirty=true;
    },hold:(k:string)=>{goal=null;keys.add(k)},release:()=>keys.clear(),pause:(v:boolean)=>{paused=v;dirty=true},
    dispose:()=>{cortex.dispose();ro.disconnect();cancelAnimationFrame(frame);canvas.onwheel=canvas.onkeydown=canvas.onkeyup=canvas.onblur=canvas.onpointerdown=canvas.onpointermove=canvas.onpointerup=canvas.onpointercancel=null}};
}
