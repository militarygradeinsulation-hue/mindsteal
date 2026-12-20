import * as T from "three";

// Spatial entrance. All geometry lives in world coordinates, including when the pilot takes control.
export function neuralFlight(scene:T.Scene, dot:T.Texture, seed:number, y:number, theme?:{primary:string;secondary:string}) {
  let state=seed||1;
  const random=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296);
  const V=T.Vector3, tau=Math.PI*2;
  const root=new T.Group(), face=new T.Group(), cortex=new T.Group();
  scene.add(root); root.position.y=y; root.add(face,cortex);
  face.position.set(0,-.81,10); cortex.position.z=10;
  const wire=new T.LineBasicMaterial({color:0x8cc4df,transparent:true,opacity:.26,depthWrite:false,blending:T.AdditiveBlending});
  const grid=(rx:number,ry:number,rz:number,x:number,h:number,z:number,head=false)=>{
    const g=new T.SphereGeometry(1,head?64:18,head?54:14);
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const a=p.getX(i), b=p.getY(i), c=p.getZ(i), u=Math.abs(a);
      const bump=(cx:number,cy:number,sx:number,sy:number)=>Math.exp(-(((u-cx)/sx)**2+((b-cy)/sy)**2));
      const depth=head&&c>0 ? .31*bump(0,-.26,.115,.12)+.17*bump(0,-.09,.095,.27)
        -.15*bump(.4,-.08,.22,.1)+.1*bump(.41,.05,.29,.06)+.12*bump(.46,-.27,.28,.13)
        +.17*bump(0,-.51,.29,.09)-.08*bump(0,-.52,.24,.019)+.29*bump(0,-.78,.38,.18):0;
      p.setXYZ(i,a*rx*(head?1+.27*Math.min(0,b):1),b*ry,c*rz+depth);
    }
    const lines=new T.LineSegments(new T.WireframeGeometry(g),wire);g.dispose();lines.position.set(x,h,z);face.add(lines);
  };
  grid(1.85,2.45,1.94,0,0,0,true);
  for(const side of [-1,1]){grid(.2,.47,.27,side*1.72,-.46,0);grid(.34,.14,.14,side*.64,-.19,1.68)}
  grid(.88,1.64,.81,0,-2.69,-.5);
  const colors=[0xff779f,0xffbf48,0x62de91,0x34e6ef,0xad83ff,0xf28d60].map((tone,i)=>
    theme?new T.Color(tone).lerp(new T.Color(i%3===2?theme.secondary:theme.primary),.76).getHex():tone);
  const tissue=new T.MeshStandardMaterial({vertexColors:true,roughness:.42,metalness:.08,transparent:true});
  for(const side of [-1,1]){
    const geo=new T.SphereGeometry(1,160,112), pos=geo.attributes.position, rgb=[];
    for(let i=0;i<pos.count;i++){
      const a=pos.getX(i),b=pos.getY(i),c=pos.getZ(i);
      const swirl=Math.sin(6*b+3*c)+Math.cos(5*a-4*c);
      const fold=Math.sin(14*a+swirl*2+3*b)+.74*Math.cos(12*b+3*Math.sin(5*c+4*a))+ .6*Math.sin(13*c-5*a);
      const groove=Math.exp(-fold*fold*6);
      const r=1-.09*groove+.023*swirl;
      pos.setXYZ(i,side*(.79+a*.755*r),b*1.23*r+.05,c*1.54*r);
      const zone=b>.42?0:Math.abs(a)>.66?4:b<-.4?5:c<0?3:side<0?2:1;
      rgb.push(...new T.Color(colors[zone]).multiplyScalar(1-.76*groove).toArray());
    }
    geo.setAttribute("color",new T.Float32BufferAttribute(rgb,3));geo.computeVertexNormals();
    cortex.add(new T.Mesh(geo,tissue));
  }
  const key=new T.DirectionalLight(0xfff5ee,2.1);key.position.set(4,6,8);root.add(key,new T.AmbientLight(0xbad6ff,.85));
  const paths:T.CatmullRomCurve3[]=[],palette:number[]=[],segments:number[]=[],tints:number[]=[];
  const add=(points:T.Vector3[],color:number)=>{
    const curve=new T.CatmullRomCurve3(points);paths.push(curve);palette.push(color);
    const pts=curve.getPoints(24), tint=new T.Color(color);
    for(let j=1;j<pts.length;j++){segments.push(...pts[j-1].toArray(),...pts[j].toArray());tints.push(...tint.toArray(),...tint.toArray())}
  };
  const hubs:number[]=[],hues:number[]=[];
  for(let i=0;i<118;i++){
    const a=random()*tau,r=.32+random()**1.5*2.6,z=4.05+random()*5.8;
    const origin=new V(Math.cos(a)*r,Math.sin(a)*r,z),color=colors[i%6];
    hubs.push(...origin.toArray());hues.push(...new T.Color(color).toArray());
    for(let branch=0;branch<4;branch++){
      const points=[origin], dir=new V(random()-.5,random()-.5,random()-.63).normalize();
      for(let k=1;k<=7;k++)points.push(points[k-1].clone().addScaledVector(dir,.21).add(new V(random()-.5,random()-.5,random()-.5).multiplyScalar(.19)));
      add(points,color);
    }
  }
  const flashes:T.Sprite[]=[];
  for(let i=0;i<8;i++){
    const a=tau*i/8, base=new V(Math.cos(a)*1.08,Math.sin(a)*.71,11.13);
    const flash=new T.Sprite(new T.SpriteMaterial({map:dot,color:colors[i%6],blending:T.AdditiveBlending,depthWrite:false}));
    flash.position.copy(base);root.add(flash);flashes.push(flash);
    for(let j=0;j<7;j++){
      const dir=new V(Math.cos(a+j*.38-1.1),Math.sin(a+j*.38-1.1),random()*.85);
      add(Array.from({length:10},(_,k)=>base.clone().addScaledVector(dir,k*.39).add(new V(random()-.5,random()-.5,random()-.5).multiplyScalar(.16))),colors[i%6]);
    }
  }
  const geometry=(coords:number[],col:number[])=>{
    const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(coords,3));g.setAttribute("color",new T.Float32BufferAttribute(col,3));return g;
  };
  const additive={vertexColors:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending};
  root.add(new T.LineSegments(geometry(segments,tints),new T.LineBasicMaterial({...additive,opacity:.55})));
  root.add(new T.Points(geometry(hubs,hues),new T.PointsMaterial({...additive,map:dot,size:.19})));
  const geo=geometry(Array(paths.length*3).fill(0),palette.flatMap(c=>new T.Color(c).lerp(new T.Color(0xffffff),.65).toArray()));
  const sparks=new T.Points(geo,new T.PointsMaterial({...additive,map:dot,size:.108}));sparks.frustumCulled=false;root.add(sparks);
  const stream=new T.CatmullRomCurve3([new V(.3,-.55,9),new V(-.39,-.42,7),new V(.22,-.38,5),new V(-.34,-.3,3),new V(.12,0,0)]);
  const trail=new T.Mesh(new T.TubeGeometry(stream,144,.017,7,false),new T.MeshBasicMaterial({color:0xc7faff,transparent:true,blending:T.AdditiveBlending,depthWrite:false}));root.add(trail);
  const beacon=new T.Sprite(new T.SpriteMaterial({map:dot,color:0xffffff,depthWrite:false,blending:T.AdditiveBlending}));root.add(beacon);beacon.scale.setScalar(.55);
  // Only draw a bridge when the two saved records cite the same source.
  const makeTrace=()=>{
    const halo=new T.Sprite(new T.SpriteMaterial({map:dot,color:0x56ffed,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
    const orbit=new T.Mesh(new T.RingGeometry(.092,.096,64),new T.MeshBasicMaterial({color:0xffe2a8,transparent:true,depthWrite:false,side:T.DoubleSide}));
    const line=new T.Line(new T.BufferGeometry().setAttribute("position",new T.Float32BufferAttribute(Array(99).fill(0),3)),new T.LineBasicMaterial({color:0x62fff1,transparent:true,opacity:.82,depthWrite:false}));
    line.frustumCulled=false;
    const current=halo.clone();current.material=halo.material.clone();current.material.color.set(0xffd899);current.scale.setScalar(.16);
    root.add(halo,orbit,line,current);
    halo.visible=orbit.visible=line.visible=current.visible=false;
    return {halo,orbit,line,current,curve:new T.QuadraticBezierCurve3(),id:-1};
  };
  const traces=Array.from({length:5},makeTrace);
  function highlight(index:number|null,related:number[]){
    traces.forEach((tr,i)=>{
      const k=i===0?index:related[i-1];
      const enabled=k!=null&&k>=0&&k<118&&index!=null&&index<118;
      tr.halo.visible=tr.orbit.visible=enabled;
      tr.current.visible=tr.line.visible=enabled&&i>0;
      tr.id=enabled?k!:-1;
      if(!enabled)return;
      tr.halo.position.fromArray(hubs,k!*3);tr.orbit.position.copy(tr.halo.position);
      if(i===0)return;
      const c=tr.curve;
      c.v0.copy(traces[0].halo.position);c.v2.copy(tr.halo.position);
      c.v1.lerpVectors(c.v0,c.v2,.5);c.v1.y+=.24+i*.09;
      const pos=tr.line.geometry.attributes.position;
      c.getPoints(32).forEach((p,j)=>pos.setXYZ(j,p.x,p.y,p.z));pos.needsUpdate=true;
    });
  }
  root.traverse(o=>o.layers.set(3));
  const v=new V();
  // Project the actual branch origins and moving impulses, in CSS pixels.
  // Each group of four axons shares its origin's record.
  const screen=new V(), matrix=new T.Matrix4();
  const dots=Array.from({length:118*5+5},(_,i)=>({x:0,y:0,id:i<118?i:Math.floor((i-118)/4),visible:false}));
  function project(camera:T.Camera,w:number,h:number){
    matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(root.matrixWorld);
    for(let i=0;i<dots.length;i++){
      const d=dots[i];
      if(i<118)screen.fromArray(hubs,i*3);
      else if(i>=590){
        const trace=traces[i-590];
        if(i===590){screen.copy(beacon.position);d.id=0}
        else if(trace.current.visible){screen.copy(trace.current.position);d.id=trace.id}
        else {d.visible=false;continue}
      }
      else screen.fromBufferAttribute(geo.attributes.position,i-118);
      screen.applyMatrix4(matrix);
      d.visible=Math.abs(screen.z)<1&&Math.abs(screen.x)<1&&Math.abs(screen.y)<1;
      d.x=(screen.x+1)*w/2;d.y=(1-screen.y)*h/2;
    }
    return dots;
  }
  return {root,project,highlight,update(t:number,z:number,camera?:T.Camera){
    traces.forEach(({halo,orbit,curve,current},i)=>{
      if(!halo.visible)return;
      const phase=(t*.56+i*.19)%1;
      if(camera)orbit.quaternion.copy(camera.quaternion);
      halo.scale.setScalar((i ? .33 : .56)+.08*Math.cos(phase*tau));
      orbit.scale.setScalar(1+phase*.9);
      orbit.material.opacity=.95*(1-phase);
      if(i)curve.getPoint(phase,current.position);
    });
    wire.opacity=.22*T.MathUtils.smoothstep(z,11.7,13.2);
    face.visible=wire.opacity>0;
    tissue.opacity=T.MathUtils.smoothstep(z,9.9,11.65);cortex.visible=tissue.opacity>0;
    cortex.scale.setScalar(1+.012*Math.sin(4*t));
    flashes.forEach((s,i)=>{const f=Math.max(0,Math.cos(t*4-i*1.7))**8;s.scale.setScalar(.21+1.24*f);s.material.opacity=.35+.65*f});
    paths.forEach((path,i)=>{path.getPoint((t*(.35+(i%9)*.05)+i*.618)%1,v);geo.attributes.position.setXYZ(i,v.x,v.y,v.z)});
    geo.attributes.position.needsUpdate=true;
    stream.getPoint((t*.32)%1,beacon.position);
  }};
}
