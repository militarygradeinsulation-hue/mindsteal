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
  // Selection must not reorder the spatial positions of the same set of records.
  const unique=[...new Map(nodes.map(n=>[n.id,n])).values()].sort((a,b)=>a.id.localeCompare(b.id));
  const groupsByName=new Map();for(const n of unique){let k=(n.group||n.category).trim()||'Other';if(!groupsByName.has(k))groupsByName.set(k,[]);groupsByName.get(k).push(n)}
  let groups=[...groupsByName.entries()].sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0]));
  const groupLimit=unique.some(n=>n.group)?12:7;
  if(groups.length>groupLimit)groups=[...groups.slice(0,groupLimit-1),['Other categories',groups.slice(groupLimit-1).flatMap(g=>g[1])]];
  const nodeMap=new Map();
  const clusters=groups.map(([name,items],i)=>{
    const random=rng(hash(name)), a=i*2.399963, gy=1-2*(i+.5)/groups.length, gr=Math.sqrt(1-gy*gy);
    const center=groups.length<=7?seats[i].slice():[Math.cos(a)*gr*1.13,gy*1.13,Math.sin(a)*gr*1.13];
    if(groups.length===1){center[0]=0;center[1]=0;center[2]=0}
    if(groups.length===2){center[0]=i===0?-.64:.64;center[1]=i===0?.28:-.28}
    const radius=(groups.length===1?.74:groups.length===2?.52:groups.length>7?.24:.32)+Math.min(.12,Math.log1p(items.length)*.027);
    const count=groups.length===1?2300:Math.floor(Math.min(1350,9500/groups.length)+Math.min(260,items.length*9));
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
    const discharges=Array.from({length:56},(_,j)=>({edge:Math.floor(random()*Math.max(1,adjacent.length)),phase:random(),speed:.55+random()*.85,hot:j%5===0}));
    return {name,items,center,radius,points:p,adjacent,discharges,color:palette[i%palette.length],phase:random()*TAU};
  });
  const seen=new Set(),links=[],pairs=new Map();
  for(const e of edges){const a=nodeMap.get(e.a),b=nodeMap.get(e.b);if(!a||!b||a===b)continue;const ends=[e.a,e.b].sort();const key=JSON.stringify([...ends,e.kind]);if(seen.has(key))continue;seen.add(key);links.push({a,b,kind:e.kind,dashed:!!e.dashed});if(a.cluster!==b.cluster){const lo=Math.min(a.cluster,b.cluster),hi=Math.max(a.cluster,b.cluster),id=lo+':'+hi;if(!pairs.has(id))pairs.set(id,{lo,hi,links:[]});pairs.get(id).links.push({a,b,kind:e.kind})}}
  const bridges=[...pairs.values()].map(pair=>{
    const random=rng(hash(pair.lo+':'+pair.hi)),a=clusters[pair.lo],b=clusters[pair.hi];
    const strands=Array.from({length:Math.min(64,15+pair.links.length*4)},(_,j)=>{
      const pick=(c)=>{const p=c.points[Math.floor(random()*c.points.length)];return [p.x,p.y,p.z]};
      return {a:pick(a),b:pick(b),phase:random(),speed:.35+random()*.60,bend:(random()-.5)*.20,hot:j%5===0}
    });return {...pair,strands}
  });
  return {clusters,nodeMap,links,bridges,total:unique.length,vertices:clusters.reduce((s,c)=>s+c.points.length,0)};
}
export function mountConstellation(canvas,graph,options={}){
  const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)return {destroy(){},setSelected(){},setGroup(){},setGraph(){},getCamera(){return {yaw:-.25,pitch:.13,zoom:1,origin:[0,0,0]}},setRunning(){},reset(){},zoom(){},focusRecord(){},focusGroup(){},setIntensity(){}};
  let selected=options.selectedId,running=options.running!==false&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
  let yaw=-.25,pitch=.13,zoom=1,targetZoom=1,origin=[0,0,0],targetOrigin=[0,0,0],t=0,last=0,paintedAt=-100,frame=0,w=0,h=0,dpr=1,disposed=false,drag=null,dirty=true,focusedGroup=null,intensity=1.5,telemetryAt=-1000,prevPaint=0,fps=0,lastTelemetryZoom=0,lastTelemetryRunning=null;
  let hitRecords=[],hitGroups=[],hitLabels=[],hitRecordLabels=[],pointers=new Map(),pinchDistance=0,visualSignals=0;
  const render=(now)=>{
    if(disposed)return;
    const elapsed=last?Math.min(.05,(now-last)/1000):0;last=now;
    // Electrical time advances independently of the camera and fixed evidence anchors.
    if(running&&!document.hidden){t+=elapsed;dirty=true}
    const dest=targetOrigin,ease=running?1-Math.exp(-Math.max(.01,elapsed)*11):1;
    if(Math.abs(zoom-targetZoom)>.002||origin.some((v,i)=>Math.abs(v-dest[i])>.002)){zoom+=(targetZoom-zoom)*ease;origin=origin.map((v,i)=>v+(dest[i]-v)*ease);dirty=true}else{zoom=targetZoom;origin=dest}
    if(dirty&&w&&h&&!document.hidden&&now-paintedAt>=32){dirty=false;paintedAt=now;draw();if(prevPaint)fps=1000/Math.max(1,now-prevPaint);prevPaint=now;if(now-telemetryAt>=550||lastTelemetryRunning!==running||(!running&&Math.abs(lastTelemetryZoom-zoom)>.01)){telemetryAt=now;lastTelemetryRunning=running;lastTelemetryZoom=zoom;options.onTelemetry?.({signals:visualSignals,zoom:Math.round(zoom*100)/100,fps:running?Math.round(fps):0})}}
    frame=requestAnimationFrame(render)
  };
  function size(){const rect=canvas.getBoundingClientRect();dpr=Math.min(1.6,window.devicePixelRatio||1);w=rect.width;h=rect.height;canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);dirty=true}
  const observer=new ResizeObserver(size);observer.observe(canvas);size();
  const centerAt=i=>graph.clusters[i].center;
  const transform=(c,p)=>{const a=c.phase*.12,co=Math.cos(a),si=Math.sin(a);return [p[0]*co+p[2]*si,p[1],-p[0]*si+p[2]*co]};
  const world=(i,offset)=>{const c=centerAt(i),v=transform(graph.clusters[i],offset);return [c[0]+v[0],c[1]+v[1],c[2]+v[2]]};
  function draw(){
    const cos=Math.cos(yaw),sin=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch),scale=Math.min(w*.36,h*.325)*zoom;
    const project=(x,y,z)=>{x-=origin[0];y-=origin[1];z-=origin[2];const X=x*cos+z*sin,Z=-x*sin+z*cos,Y=y*cp-Z*sp,D=y*sp+Z*cp;const k=3.65/Math.max(1.6,3.65-D);return {x:w*.5+X*scale*k,y:h*.51-Y*scale*k,z:D,k}};
    visualSignals=0;ctx.setTransform(dpr,0,0,dpr,0,0);ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
    ctx.fillStyle='#020306';ctx.fillRect(0,0,w,h);
    const grad=ctx.createRadialGradient(w*.5,h*.48,0,w*.5,h*.48,Math.max(w,h)*.65);grad.addColorStop(0,'#0d1019');grad.addColorStop(.64,'#06080c');grad.addColorStop(1,'#020306');ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
    // Spatial reference cage, deliberately quiet to keep the organic cloud dominant.
    ctx.strokeStyle='#9ab0c2';ctx.globalAlpha=.11;ctx.lineWidth=.65;
    for(let ring=0;ring<4;ring++){ctx.beginPath();for(let i=0;i<=96;i++){const a=i/96*TAU,rot=ring*TAU/8;const q=project(Math.cos(a)*1.42,Math.sin(a)*1.42*Math.cos(rot),Math.sin(a)*1.42*Math.sin(rot));if(i)ctx.lineTo(q.x,q.y);else ctx.moveTo(q.x,q.y)}ctx.stroke()}
    ctx.globalAlpha=.18;ctx.fillStyle='#92a1b7';ctx.font='9px monospace';for(let i=0;i<12;i++){const a=i/12*TAU,q=project(Math.cos(a)*1.44,Math.sin(a)*1.44,0);ctx.fillRect(q.x-1,q.y-1,2,2)}
    const centers=graph.clusters.map((_,i)=>centerAt(i)), rotations=graph.clusters.map(c=>{const a=c.phase*.12;return [Math.cos(a),Math.sin(a)]});
    const local=(i,offset)=>{const c=centers[i],[co,si]=rotations[i];return project(c[0]+offset[0]*co+offset[2]*si,c[1]+offset[1],c[2]-offset[0]*si+offset[2]*co)};
    const nodePos=a=>local(a.cluster,a.offset);
    const projected=graph.clusters.map((c,i)=>c.points.map(p=>local(i,[p.x+.012*Math.sin(t*1.5+p.phase),p.y+.013*Math.cos(t*1.2+p.phase),p.z])));
    const focus=selected?graph.nodeMap.get(selected):null, groupIndex=graph.clusters.findIndex(c=>c.name===focusedGroup);
    const brightGroup=focus?.cluster??(groupIndex>=0?groupIndex:undefined);
    // Wide low-alpha stroke followed by a sharp luminous center creates an electrical pulse.
    function pulse(a,b,color,alpha,width){
      if(alpha<=0)return;ctx.strokeStyle=color;ctx.globalAlpha=alpha*.13;ctx.lineWidth=width*5;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
      ctx.globalAlpha=alpha;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
      ctx.fillStyle='#f1ffff';ctx.globalAlpha=Math.min(1,alpha*.9);ctx.fillRect(b.x-width*.65,b.y-width*.65,width*1.3,width*1.3);visualSignals++;
    }
    // Each bundle is a stylized depiction of one or more existing cross-category links.
    ctx.globalCompositeOperation='lighter';
    for(const pair of graph.bridges){
      const highlighted=brightGroup!==undefined&&(brightGroup===pair.lo||brightGroup===pair.hi);
      for(const s of pair.strands){
        const a=local(pair.lo,s.a),b=local(pair.hi,s.b),dx=b.x-a.x,dy=b.y-a.y;
        const mx=(a.x+b.x)/2-dy*s.bend,my=(a.y+b.y)/2+dx*s.bend;
        const pt=f=>({x:(1-f)*(1-f)*a.x+2*(1-f)*f*mx+f*f*b.x,y:(1-f)*(1-f)*a.y+2*(1-f)*f*my+f*f*b.y});
        ctx.lineWidth=s.hot?.75:.42;ctx.strokeStyle=s.hot?'#e3d6f1':'#b1bccf';ctx.globalAlpha=(s.hot?.36:.13)*(brightGroup!==undefined&&!highlighted?.23:1);
        ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo(mx,my,b.x,b.y);ctx.stroke();
        const f=(t*s.speed*(.7+intensity*.45)+s.phase)%1, q=pt(f),q2=pt(Math.max(0,f-(s.hot?.17:.095)));
        if((brightGroup===undefined||highlighted)&&s.phase<Math.min(1,intensity*.8))pulse(q2,q,s.hot?'#a9faff':'#eaccff',s.hot?.94:.56,s.hot?1.25:.70);
        if(s.hot&&highlighted&&f>.88){ctx.globalAlpha=(1-f)*.8;ctx.strokeStyle='#e9fdff';ctx.lineWidth=1;ctx.beginPath();ctx.arc(b.x,b.y,3+(f-.88)*85,0,TAU);ctx.stroke()}
      }
    }
    const sorted=graph.clusters.map((c,i)=>({c,i,center:local(i,[0,0,0])})).sort((a,b)=>a.center.z-b.center.z);
    for(const {c,i,center} of sorted){
      const p=projected[i],dim=brightGroup!==undefined&&brightGroup!==i?.37:1, radius=c.radius*scale*center.k;
      if(center.x+radius*2<0||center.x-radius*2>w||center.y+radius*2<0||center.y-radius*2>h)continue;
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
      // Local discharges travel along decorative mesh segments. They are not brain measurements.
      const wave=.52+.48*Math.sin(t*2.3+c.phase+i*.7);
      for(const s of c.discharges.slice(0,Math.round(22+intensity*16))){
        const e=c.adjacent[s.edge];if(!e)continue;
        const a=p[e[0]],b=p[e[1]],f=(t*s.speed*(intensity*.6+.5)+s.phase)%1;
        if(f>.72)continue;
        const u=Math.max(0,f-.35),q={x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f},tail={x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u};
        const alpha=(s.hot?.9:.54)*dim*(.6+.4*wave);pulse(tail,q,s.hot?'#c7ffff':'#f5a7da',alpha,s.hot?1.7:.9);
      }
      // Soft, rhythmic excitation and tiny expanding rings around a subset of decorative endpoints.
      if(running&&dim>.5)for(let k=0;k<8;k++){
        const f=(t*.68+c.phase*.13+k*.173)%1;if(f>.14)continue;const q=p[(k*197+13)%p.length];if(!q)continue;
        ctx.globalAlpha=(1-f/.14)*.6;ctx.strokeStyle=k%2?'#fcb4e5':'#b9f8ff';ctx.lineWidth=.9;ctx.beginPath();ctx.arc(q.x,q.y,2+f*58*intensity,0,TAU);ctx.stroke();
      }
      ctx.fillStyle='#f0e9f7';ctx.globalAlpha=.84*dim;
      for(let j=0;j<p.length;j++){if(!c.points[j].bright)continue;const q=p[j];ctx.fillRect(q.x-1,q.y-1,2,2)}
    }
    ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
    hitRecords=[];hitGroups=[];hitLabels=[];hitRecordLabels=[];
    // Promote selectable evidence records in the focused cluster and actual linked neighbours.
    const all=[...graph.nodeMap.values()],maxAnchors=160;
    const preferred=brightGroup!==undefined?all.filter(a=>a.cluster===brightGroup):all;
    const anchors=preferred.slice(0,maxAnchors);
    if(focus&&!anchors.includes(focus))anchors.push(focus);
    if(focus)for(const e of graph.links){const other=e.a===focus?e.b:e.b===focus?e.a:null;if(other&&!anchors.includes(other)&&anchors.length<maxAnchors+32)anchors.push(other)}
    if(focus){
      ctx.globalCompositeOperation='lighter';
      for(const e of graph.links){if(e.a!==focus&&e.b!==focus)continue;const a=nodePos(e.a),b=nodePos(e.b);ctx.strokeStyle='#dbe8ff';ctx.globalAlpha=.72;ctx.lineWidth=1.05;ctx.setLineDash(e.dashed?[3,4]:[]);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.setLineDash([]);
        const f=(t*(.4+intensity*.43)+hash(e.kind+e.a.n.id+e.b.n.id)/4294967296)%1,u=Math.max(0,f-.16);pulse({x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u},{x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f},'#b9ffff',.96,1.9);
      }
    }
    ctx.globalCompositeOperation='source-over';
    for(const a of anchors){const q=nodePos(a),active=a.n.id===selected,r=active?7:zoom>1.8?4.7:2.5;
      if(q.x<0||q.x>w||q.y<0||q.y>h)continue;
      hitRecords.push({x:q.x,y:q.y,id:a.n.id,r:r+4,depth:q.z});ctx.strokeStyle=active?'#ffe0a4':'#f5f1ff';ctx.fillStyle=active?'#cf9d55':'#100e1e';ctx.globalAlpha=active?1:zoom>1.8?.97:.62;ctx.lineWidth=active?1.8:1;
      ctx.beginPath();ctx.moveTo(q.x,q.y-r);ctx.lineTo(q.x+r,q.y);ctx.lineTo(q.x,q.y+r);ctx.lineTo(q.x-r,q.y);ctx.closePath();ctx.fill();ctx.stroke();
      if(active){ctx.globalAlpha=.7;ctx.strokeStyle='#fce5af';ctx.beginPath();ctx.arc(q.x,q.y,14,0,TAU);ctx.stroke()}
    }
    const labelRects=[];
    function label(x,y,primary,secondary,color){ctx.globalAlpha=1;ctx.font='600 11px ui-monospace,monospace';const width=Math.min(w-16,Math.max(ctx.measureText(primary).width,secondary.length*5.4)+10);x=clamp(x,8,w-width-8);y=clamp(y,8,h-32);if(labelRects.some(b=>x<b.x+b.w&&x+width>b.x&&y<b.y+28&&y+28>b.y))return;labelRects.push({x,y,w:width});ctx.fillStyle='#06070ddc';ctx.fillRect(x-3,y-3,width+4,28);ctx.fillStyle=color;ctx.fillText(primary,x,y+7,width);ctx.font='9px ui-monospace,monospace';ctx.fillStyle='#9997aa';ctx.fillText(secondary,x,y+19,width);return {x,y,w:width}}
    if(focus){const q=nodePos(focus);label(q.x+15,q.y-44,focus.n.title,focus.n.category,'#ffe2aa')}
    if(zoom>1.8&&brightGroup!==undefined){for(const a of anchors.slice(0,24)){if(a===focus)continue;const q=nodePos(a);if(q.x>0&&q.x<w&&q.y>0&&q.y<h){const l=label(q.x+6,q.y+8,a.n.title.slice(0,38),a.n.category,'#c2e3ee');if(l)hitRecordLabels.push({...l,id:a.n.id})}}}
    for(const {c,i,center} of sorted.reverse()){
      const r=c.radius*scale*center.k,px=center.x+(center.x>w*.5?r*.46:-r*.78),py=center.y-r*.72;
      if(center.x+r<0||center.x-r>w||center.y+r<0||center.y-r>h)continue;
      const l=label(px,py,c.name.toUpperCase(),c.items.length+' evidence records',c.color);if(l){hitLabels.push({...l,name:c.name});ctx.globalAlpha=.6;ctx.strokeStyle=c.color;ctx.lineWidth=.7;ctx.beginPath();ctx.moveTo(center.x,center.y-r*.25);ctx.lineTo(l.x+6,l.y+25);ctx.stroke()}
      hitGroups.push({x:center.x,y:center.y,r:r*.8,name:c.name,depth:center.z});
    }
    ctx.globalAlpha=1;
    if(!graph.total){ctx.fillStyle='#a7a6b7';ctx.font='12px monospace';ctx.textAlign='center';ctx.fillText('No evidence records to display',w/2,h/2);ctx.textAlign='left'}
  }
  const point=e=>{const r=canvas.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}};
  // Inspecting evidence is independent of deliberately framing it with the camera.
  function setSelected(id){selected=graph.nodeMap.has(id)?id:undefined;focusedGroup=null;dirty=true}
  function setGroup(name){focusedGroup=graph.clusters.some(c=>c.name===name)?name:null;selected=undefined;dirty=true}
  function focusGroup(name){const i=graph.clusters.findIndex(c=>c.name===name);if(i<0)return;setGroup(name);targetOrigin=[...centerAt(i)];targetZoom=clamp(Math.max(targetZoom,1.13/graph.clusters[i].radius,2.25),.5,8);dirty=true;}
  function focusRecord(id){const a=graph.nodeMap.get(id);if(!a)return;setSelected(id);targetOrigin=world(a.cluster,a.offset);targetZoom=clamp(Math.max(targetZoom,3.7,1.65/graph.clusters[a.cluster].radius),.5,8);dirty=true;}
  function chooseRecord(id){setSelected(id);options.onSelect?.(id)}
  function chooseGroup(name){setGroup(name);options.onGroupSelect?.(name)}
  function setGraph(next){if(next===graph)return;graph=next;
    if(selected&&!graph.nodeMap.has(selected))selected=undefined;
    if(focusedGroup&&!graph.clusters.some(c=>c.name===focusedGroup))focusedGroup=null;
    hitRecords=[];hitGroups=[];hitLabels=[];hitRecordLabels=[];dirty=true;
  }
  function down(e){if(e.button!==0&&e.pointerType!=='touch')return;const p=point(e);pointers.set(e.pointerId,p);canvas.setPointerCapture(e.pointerId);if(pointers.size===1){targetZoom=zoom;targetOrigin=[...origin];drag={...p,dx:0,dy:0,id:e.pointerId,multi:false};}else if(pointers.size===2){const [a,b]=[...pointers.values()];pinchDistance=Math.hypot(a.x-b.x,a.y-b.y);if(drag)drag.multi=true;}}
  function move(e){if(!pointers.has(e.pointerId))return;const p=point(e);pointers.set(e.pointerId,p);if(pointers.size>=2){const [a,b]=[...pointers.values()],dist=Math.hypot(a.x-b.x,a.y-b.y);if(pinchDistance>0){const prior=targetZoom;targetZoom=clamp(targetZoom*dist/pinchDistance,.5,8);if(drag&&Math.abs(prior-targetZoom)>.001)drag.pinched=true;}pinchDistance=dist;dirty=true;return;}if(!drag||drag.id!==e.pointerId)return;const dx=p.x-drag.x,dy=p.y-drag.y;drag.dx+=Math.abs(dx);drag.dy+=Math.abs(dy);drag.x=p.x;drag.y=p.y;if(drag.dx+drag.dy>4){yaw+=dx*.009;pitch=clamp(pitch+dy*.008,-1.2,1.2);dirty=true}}
  function up(e){if(!pointers.has(e.pointerId))return;const p=point(e);pointers.delete(e.pointerId);if(drag&&e.pointerId===drag.id&&!drag.multi&&drag.dx+drag.dy<5){
      const near=hitRecords.map(n=>({...n,d:Math.hypot(n.x-p.x,n.y-p.y)})).filter(n=>n.d<n.r).sort((a,b)=>a.d-b.d||b.depth-a.depth)[0];
      const recordLabel=hitRecordLabels.find(l=>p.x>=l.x-3&&p.x<=l.x+l.w+3&&p.y>=l.y-4&&p.y<=l.y+27);
      const label=hitLabels.find(l=>p.x>=l.x-3&&p.x<=l.x+l.w+3&&p.y>=l.y-4&&p.y<=l.y+27);
      const group=hitGroups.filter(g=>Math.hypot(g.x-p.x,g.y-p.y)<g.r).sort((a,b)=>b.depth-a.depth)[0];
      if(recordLabel)chooseRecord(recordLabel.id);else if(near&&(zoom>1.65||!group))chooseRecord(near.id);else if(label)chooseGroup(label.name);else if(group)chooseGroup(group.name);else if(near)chooseRecord(near.id);
    }if(!pointers.size){if(drag?.pinched)options.onInteraction?.("pinch");else if(drag&&!drag.multi&&drag.dx+drag.dy>=5)options.onInteraction?.("orbit");drag=null;pinchDistance=0}}
  function cancel(e){pointers.delete(e.pointerId);if(drag?.id===e.pointerId)drag.multi=true;if(!pointers.size){drag=null;pinchDistance=0}}
  function wheel(e){e.preventDefault();const prior=targetZoom;targetZoom=clamp(targetZoom*Math.exp(-e.deltaY*.001),.5,8);if(prior!==targetZoom)options.onInteraction?.("wheel");dirty=true}
  function key(e){if(e.key==='ArrowLeft'||e.key==='ArrowRight'){yaw+=e.key==='ArrowLeft'?-.12:.12}else if(e.key==='ArrowUp'||e.key==='ArrowDown'){pitch=clamp(pitch+(e.key==='ArrowUp'?-.12:.12),-1.2,1.2)}else if(e.key==='+'||e.key==='='){targetZoom=clamp(targetZoom*1.12,.5,8)}else if(e.key==='-'){targetZoom=clamp(targetZoom/1.12,.5,8)}else return;options.onInteraction?.(e.key.startsWith("Arrow")?"orbit":"keyboard");e.preventDefault();dirty=true}
  const listeners=[['pointerdown',down],['pointermove',move],['pointerup',up],['pointercancel',cancel],['lostpointercapture',cancel],['wheel',wheel],['keydown',key]];
  listeners.forEach(([name,fn])=>canvas.addEventListener(name,fn,{passive:false}));frame=requestAnimationFrame(render);
  return {destroy(){disposed=true;cancelAnimationFrame(frame);observer.disconnect();listeners.forEach(([name,fn])=>canvas.removeEventListener(name,fn))},setSelected,setGroup,setGraph,getCamera(){return {yaw,pitch,zoom,origin:[...origin]}},setRunning(value){running=value;dirty=true},reset(){yaw=-.25;pitch=.13;targetZoom=1;targetOrigin=[0,0,0];focusedGroup=null;selected=undefined;dirty=true},zoom(f){targetZoom=clamp(targetZoom*f,.5,8);dirty=true},focusRecord,focusGroup,setIntensity(v){intensity=clamp(v,0.5,2.5);dirty=true}};
}

