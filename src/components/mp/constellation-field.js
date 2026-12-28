// Mindprint evidence constellation: procedural 3D field, projected to Canvas 2D.
// Visual reference: ATSMATRIX agent visualizer (anyel1to/atsmatrix-agent-visualizeR--ANYEL1TO, MIT). Independent 3D implementation.
// The visual mesh is decoration, not a claim about evidence or brain anatomy.
// Real inter-record connections alone drive bridge bundles.
const TAU=Math.PI*2;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function hash(s){let n=2166136261;for(let i=0;i<s.length;i++){n^=s.charCodeAt(i);n=Math.imul(n,16777619)}return n>>>0}
function rng(seed){return ()=>{seed=(seed+0x6D2B79F5)|0;let t=Math.imul(seed^(seed>>>15),1|seed);t^=t+Math.imul(t^(t>>>7),61|t);return ((t^(t>>>14))>>>0)/4294967296}}
const palette=['#b4e9ee','#d18ea9','#c3a9e4','#98b9ce','#e2afce','#8dd3d3','#d5c4dc'];
const seats=[[.03,.82,.02],[-.96,.24,.14],[.93,.26,-.22],[-.56,-.79,-.24],[.56,-.74,.25],[.05,.02,-.78],[.18,-.08,.87]];
export function buildConstellation(nodes,edges){
  const unique=[...new Map(nodes.map(n=>[n.id,n])).values()];
  const groupsByName=new Map();for(const n of unique){let k=n.category.trim()||'Other';if(!groupsByName.has(k))groupsByName.set(k,[]);groupsByName.get(k).push(n)}
  let groups=[...groupsByName.entries()].sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0]));
  if(groups.length>7)groups=[...groups.slice(0,6),['Other categories',groups.slice(6).flatMap(g=>g[1])]];
  const nodeMap=new Map();
  const clusters=groups.map(([name,items],i)=>{
    const random=rng(hash(name)), center=seats[i].slice();
    if(groups.length===1){center[0]=0;center[1]=0;center[2]=0}
    if(groups.length===2){center[0]=i===0?-.64:.64;center[1]=i===0?.28:-.28}
    const radius=(groups.length===1?.74:groups.length===2?.52:.32)+Math.min(.12,Math.log1p(items.length)*.027);
    const count=groups.length===1?2300:Math.floor(1350+Math.min(420,items.length*12));
    // An irregular, multi-lobed volume with a cyan outer membrane and rose-violet inner tissue.
    const lobes=Array.from({length:8},(_,k)=>{const a=k*2.39996;return [Math.cos(a)*radius*.65,((k/7)-.5)*radius*1.3,Math.sin(a)*radius*.46]});
    const p=[];const adjacent=[];
    for(let j=0;j<count;j++){
      const a=random()*TAU,u=random()*2-1, b=Math.sqrt(1-u*u), l=lobes[j%lobes.length];
      const outer=random()>.61, rad=(outer?.67+.33*random():Math.cbrt(random())*.95)*radius*.64;
      const warp=1+.20*Math.sin(a*4+j%3)+.13*Math.cos(u*14);
      const x=l[0]+Math.cos(a)*b*rad*warp,y=l[1]+u*rad*1.12,z=l[2]+Math.sin(a)*b*rad*warp;
      p.push({x,y,z,phase:random()*TAU,tone:outer?(j%5===0?2:0):j%4===0?2:1,bright:random()>.96});
    }
    // Spatial hash bounds the one-time nearest-neighbour search.
    const cell=radius*.24,grid=new Map(),key=(x,y,z)=>x+','+y+','+z;
    for(let j=0;j<p.length;j++){const a=p[j],k=key(Math.floor(a.x/cell),Math.floor(a.y/cell),Math.floor(a.z/cell));if(!grid.has(k))grid.set(k,[]);grid.get(k).push(j)}
    for(let j=0;j<p.length;j++){
      const a=p[j],near=[],gx=Math.floor(a.x/cell),gy=Math.floor(a.y/cell),gz=Math.floor(a.z/cell);
      for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(let dz=-1;dz<=1;dz++)for(const k of grid.get(key(gx+dx,gy+dy,gz+dz))??[]){if(j===k)continue;const b=p[k],d=(a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2;if(d<radius*radius*.10)near.push([d,k])}
      near.sort((a,b)=>a[0]-b[0]);for(const [,k] of near.slice(0,j%5===0?10:6)){if(k>j)adjacent.push([j,k]);}
      if(j%3===0&&near.length>12)adjacent.push([j,near[Math.min(near.length-1,16)][1]]);
    }
    items.forEach((n,j)=>{const a=j*2.39996,u=1-2*(j+.5)/items.length,q=Math.sqrt(Math.max(0,1-u*u));nodeMap.set(n.id,{n,cluster:i,offset:[Math.cos(a)*q*radius*.62,u*radius*.67,Math.sin(a)*q*radius*.62]})});
    return {name,items,center,radius,points:p,adjacent,color:palette[i],phase:random()*TAU};
  });
  const seen=new Set(),links=[],pairs=new Map();
  for(const e of edges){const a=nodeMap.get(e.a),b=nodeMap.get(e.b);if(!a||!b||a===b)continue;const ends=[e.a,e.b].sort();const key=JSON.stringify([...ends,e.kind]);if(seen.has(key))continue;seen.add(key);links.push({a,b,kind:e.kind,dashed:!!e.dashed});if(a.cluster!==b.cluster){const lo=Math.min(a.cluster,b.cluster),hi=Math.max(a.cluster,b.cluster),id=lo+':'+hi;if(!pairs.has(id))pairs.set(id,{lo,hi,links:[]});pairs.get(id).links.push({a,b,kind:e.kind})}}
  const bridges=[...pairs.values()].map(pair=>{
    const random=rng(hash(pair.lo+':'+pair.hi)),a=clusters[pair.lo],b=clusters[pair.hi];
    const strands=Array.from({length:Math.min(64,15+pair.links.length*4)},(_,j)=>{
      const pick=(c)=>{const p=c.points[Math.floor(random()*c.points.length)];return [p.x,p.y,p.z]};
      return {a:pick(a),b:pick(b),phase:random(),speed:.045+random()*.11,bend:(random()-.5)*.20,hot:j%5===0}
    });return {...pair,strands}
  });
  return {clusters,nodeMap,links,bridges,total:unique.length,vertices:clusters.reduce((s,c)=>s+c.points.length,0)};
}
export function mountConstellation(canvas,graph,options={}){
  const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)return {destroy(){},setSelected(){},setRunning(){},reset(){},zoom(){}};
  let selected=options.selectedId,running=options.running!==false&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
  let yaw=-.25,pitch=.13,zoom=1,t=0,last=0,paintedAt=-100,frame=0,w=0,h=0,dpr=1,disposed=false,drag=null,dirty=true;
  let hitRecords=[],hitGroups=[];
  const render=(now)=>{
    if(disposed)return;
    const elapsed=last?Math.min(.05,(now-last)/1000):0;last=now;
    if(running&&!document.hidden&&!drag){t+=elapsed;yaw+=elapsed*.19;dirty=true}
    if(dirty&&w&&h&&!document.hidden&&now-paintedAt>=32){dirty=false;paintedAt=now;draw()}
    frame=requestAnimationFrame(render)
  };
  function size(){const rect=canvas.getBoundingClientRect();dpr=Math.min(1.6,window.devicePixelRatio||1);w=rect.width;h=rect.height;canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);dirty=true}
  const observer=new ResizeObserver(size);observer.observe(canvas);size();
  function draw(){
    const cos=Math.cos(yaw),sin=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch),scale=Math.min(w*.36,h*.325)*zoom;
    const project=(x,y,z)=>{const X=x*cos+z*sin,Z=-x*sin+z*cos,Y=y*cp-Z*sp,D=y*sp+Z*cp;const k=3.65/Math.max(1.6,3.65-D);return {x:w*.5+X*scale*k,y:h*.51-Y*scale*k,z:D,k}};
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
    ctx.fillStyle='#020306';ctx.fillRect(0,0,w,h);
    const grad=ctx.createRadialGradient(w*.5,h*.48,0,w*.5,h*.48,Math.max(w,h)*.65);grad.addColorStop(0,'#0d1019');grad.addColorStop(.64,'#06080c');grad.addColorStop(1,'#020306');ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
    // Spatial reference cage, deliberately quiet to keep the organic cloud dominant.
    ctx.strokeStyle='#9ab0c2';ctx.globalAlpha=.11;ctx.lineWidth=.65;
    for(let ring=0;ring<4;ring++){ctx.beginPath();for(let i=0;i<=96;i++){const a=i/96*TAU,rot=ring*TAU/8;const q=project(Math.cos(a)*1.42,Math.sin(a)*1.42*Math.cos(rot),Math.sin(a)*1.42*Math.sin(rot));if(i)ctx.lineTo(q.x,q.y);else ctx.moveTo(q.x,q.y)}ctx.stroke()}
    ctx.globalAlpha=.18;ctx.fillStyle='#92a1b7';ctx.font='9px monospace';for(let i=0;i<12;i++){const a=i/12*TAU,q=project(Math.cos(a)*1.44,Math.sin(a)*1.44,0);ctx.fillRect(q.x-1,q.y-1,2,2)}
    const centers=graph.clusters.map(c=>[c.center[0]+Math.sin(t*.55+c.phase)*.025,c.center[1]+Math.cos(t*.6+c.phase)*.025,c.center[2]+Math.sin(t*.4+c.phase)*.02]);
    const transform=(c,p)=>{const a=t*.11+c.phase*.12,co=Math.cos(a),si=Math.sin(a);return [p[0]*co+p[2]*si,p[1],-p[0]*si+p[2]*co]};
    const local=(i,offset)=>{
      const c=centers[i],v=transform(graph.clusters[i],offset);return project(c[0]+v[0],c[1]+v[1],c[2]+v[2]);
    };
    const nodePos=a=>local(a.cluster,a.offset);
    const projected=graph.clusters.map((c,i)=>c.points.map(p=>local(i,[p.x+.012*Math.sin(t*1.5+p.phase),p.y+.013*Math.cos(t*1.2+p.phase),p.z])));
    const focus=selected?graph.nodeMap.get(selected):null;
    // Each bundle is a stylized depiction of one or more existing cross-category links.
    ctx.globalCompositeOperation='lighter';
    for(const pair of graph.bridges){
      const highlighted=focus&&(focus.cluster===pair.lo||focus.cluster===pair.hi);
      for(const s of pair.strands){
        const a=local(pair.lo,s.a),b=local(pair.hi,s.b),dx=b.x-a.x,dy=b.y-a.y;
        const mx=(a.x+b.x)/2-dy*s.bend,my=(a.y+b.y)/2+dx*s.bend;
        const pt=f=>({x:(1-f)*(1-f)*a.x+2*(1-f)*f*mx+f*f*b.x,y:(1-f)*(1-f)*a.y+2*(1-f)*f*my+f*f*b.y});
        ctx.lineWidth=s.hot?.75:.42;ctx.strokeStyle=s.hot?'#e3d6f1':'#b1bccf';ctx.globalAlpha=(s.hot?.36:.13)*(focus&&!highlighted?.38:1);
        ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo(mx,my,b.x,b.y);ctx.stroke();
        const f=(t*s.speed+s.phase)%1, q=pt(f),q2=pt(Math.max(0,f-.14)),q3=pt(Math.min(1,f+.013));
        ctx.globalAlpha=s.hot?.92:.47;ctx.strokeStyle=s.hot?'#f5e0f5':'#c6d9e9';ctx.lineWidth=s.hot?1.05:.63;ctx.beginPath();ctx.moveTo(q2.x,q2.y);ctx.lineTo(q.x,q.y);ctx.lineTo(q3.x,q3.y);ctx.stroke();
      }
    }
    const sorted=graph.clusters.map((c,i)=>({c,i,center:local(i,[0,0,0])})).sort((a,b)=>a.center.z-b.center.z);
    for(const {c,i,center} of sorted){
      const p=projected[i],dim=focus&&focus.cluster!==i?.59:1, radius=c.radius*scale*center.k;
      ctx.globalCompositeOperation='source-over';ctx.globalAlpha=.9*dim;
      const fog=ctx.createRadialGradient(center.x,center.y,0,center.x,center.y,radius*1.45);fog.addColorStop(0,'#723c695c');fog.addColorStop(.48,'#46546e40');fog.addColorStop(1,'#02030600');
      ctx.fillStyle=fog;ctx.fillRect(center.x-radius*1.45,center.y-radius*1.45,radius*2.9,radius*2.9);
      ctx.globalCompositeOperation='lighter';
      // Layers of thin, depth-weighted local tissue; all lines are decorative.
      for(let tone=0;tone<3;tone++){
        ctx.strokeStyle=['#7bc7ce','#d56f9c','#a88ac7'][tone];ctx.lineWidth=tone===0?.62:.60;ctx.globalAlpha=[.31,.29,.25][tone]*dim;
        ctx.beginPath();for(const [a,b] of c.adjacent){if(c.points[a].tone!==tone)continue;ctx.moveTo(p[a].x,p[a].y);ctx.lineTo(p[b].x,p[b].y)}ctx.stroke();
      }
      for(let tone=0;tone<3;tone++){
        ctx.fillStyle=['#a7d8d9','#db81a9','#b6a1de'][tone];ctx.globalAlpha=[.70,.68,.59][tone]*dim;
        for(let j=0;j<p.length;j++){let a=c.points[j];if(a.tone!==tone||a.bright)continue;const q=p[j],s=clamp(q.k*1.0,.7,1.7);ctx.fillRect(q.x-s/2,q.y-s/2,s,s)}
      }
      ctx.fillStyle='#f0e9f7';ctx.globalAlpha=.84*dim;
      for(let j=0;j<p.length;j++){if(!c.points[j].bright)continue;const q=p[j];ctx.fillRect(q.x-1,q.y-1,2,2)}
    }
    ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
    hitRecords=[];hitGroups=[];
    // Actual evidence anchors are distinguishable from visual filaments.
    const maxAnchors=160;let anchors=[...graph.nodeMap.values()];if(anchors.length>maxAnchors)anchors=anchors.slice(0,maxAnchors);if(focus&&!anchors.includes(focus))anchors.push(focus);
    for(const a of anchors){const q=nodePos(a),active=a.n.id===selected;hitRecords.push({x:q.x,y:q.y,id:a.n.id});ctx.strokeStyle=active?'#ffe0a4':'#f5f1ff';ctx.globalAlpha=active?1:.48;ctx.lineWidth=active?1.6:.8;ctx.strokeRect(q.x-(active?4:1.6),q.y-(active?4:1.6),active?8:3.2,active?8:3.2)}
    if(focus){for(const e of graph.links){if(e.a!==focus&&e.b!==focus)continue;const a=nodePos(e.a),b=nodePos(e.b);ctx.strokeStyle='#ffd2a5';ctx.globalAlpha=.76;ctx.lineWidth=1.05;ctx.setLineDash(e.dashed?[3,4]:[]);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke()}ctx.setLineDash([])}
    const labelRects=[];
    function label(x,y,primary,secondary,color){ctx.globalAlpha=1;ctx.font='600 11px ui-monospace,monospace';const width=Math.min(w-16,Math.max(ctx.measureText(primary).width,secondary.length*5.4)+10);x=clamp(x,8,w-width-8);y=clamp(y,8,h-32);if(labelRects.some(b=>x<b.x+b.w&&x+width>b.x&&y<b.y+28&&y+28>b.y))return;labelRects.push({x,y,w:width});ctx.fillStyle='#06070ddc';ctx.fillRect(x-3,y-3,width+4,28);ctx.fillStyle=color;ctx.fillText(primary,x,y+7,width);ctx.font='9px ui-monospace,monospace';ctx.fillStyle='#9997aa';ctx.fillText(secondary,x,y+19,width);return {x,y,w:width}}
    if(focus){const q=nodePos(focus);label(q.x+10,q.y-34,focus.n.title,focus.n.category,'#ffe2aa')}
    for(const {c,i,center} of sorted.reverse()){
      const r=c.radius*scale*center.k,px=center.x+(center.x>w*.5?r*.46:-r*.78),py=center.y-r*.72;
      const l=label(px,py,c.name.toUpperCase(),c.items.length+' evidence records',c.color);if(l){ctx.globalAlpha=.6;ctx.strokeStyle=c.color;ctx.lineWidth=.7;ctx.beginPath();ctx.moveTo(center.x,center.y-r*.25);ctx.lineTo(l.x+6,l.y+25);ctx.stroke()}
      hitGroups.push({x:center.x,y:center.y,r:r*.65,id:c.items[0]?.id});
    }
    ctx.globalAlpha=1;
    if(!graph.total){ctx.fillStyle='#a7a6b7';ctx.font='12px monospace';ctx.textAlign='center';ctx.fillText('No evidence records to display',w/2,h/2);ctx.textAlign='left'}
  }
  const point=e=>{const r=canvas.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}};
  function down(e){if(e.button!==0)return;drag={...point(e),dx:0,dy:0,id:e.pointerId};canvas.setPointerCapture(e.pointerId)}
  function move(e){if(!drag||e.pointerId!==drag.id)return;const p=point(e),dx=p.x-drag.x,dy=p.y-drag.y;drag.dx+=Math.abs(dx);drag.dy+=Math.abs(dy);drag.x=p.x;drag.y=p.y;if(drag.dx+drag.dy>4){yaw+=dx*.009;pitch=clamp(pitch+dy*.008,-1.1,1.1);dirty=true}}
  function up(e){if(!drag||e.pointerId!==drag.id)return;const p=point(e);if(drag.dx+drag.dy<5){const nearest=hitRecords.map(n=>({...n,d:Math.hypot(n.x-p.x,n.y-p.y)})).sort((a,b)=>a.d-b.d)[0];const group=hitGroups.find(g=>Math.hypot(g.x-p.x,g.y-p.y)<g.r);const id=nearest&&nearest.d<14?nearest.id:group?.id;if(id)options.onSelect?.(id)}drag=null}
  function cancel(){drag=null}
  function wheel(e){e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.001),.6,2.6);dirty=true}
  function key(e){if(e.key==='ArrowLeft'||e.key==='ArrowRight'){yaw+=e.key==='ArrowLeft'?-.12:.12}else if(e.key==='ArrowUp'||e.key==='ArrowDown'){pitch=clamp(pitch+(e.key==='ArrowUp'?-.12:.12),-1.1,1.1)}else if(e.key==='+'||e.key==='='){zoom=clamp(zoom*1.1,.6,2.6)}else if(e.key==='-'){zoom=clamp(zoom/1.1,.6,2.6)}else return;e.preventDefault();dirty=true}
  const listeners=[['pointerdown',down],['pointermove',move],['pointerup',up],['pointercancel',cancel],['lostpointercapture',cancel],['wheel',wheel],['keydown',key]];
  listeners.forEach(([name,fn])=>canvas.addEventListener(name,fn,{passive:false}));frame=requestAnimationFrame(render);
  return {destroy(){disposed=true;cancelAnimationFrame(frame);observer.disconnect();listeners.forEach(([name,fn])=>canvas.removeEventListener(name,fn))},setSelected(id){selected=id;dirty=true},setRunning(value){running=value;dirty=true},reset(){yaw=-.25;pitch=.13;zoom=1;dirty=true},zoom(f){zoom=clamp(zoom*f,.6,2.6);dirty=true}};
}
