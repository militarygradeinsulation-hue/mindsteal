import {scenery} from "./story-scenery";
import {signature,storyWorld,type StoryWorld} from "./story-world";
import * as THREE from "three";
import { arch } from "./memory-arch";

export type Landmark = {room:number; record:number; title:string; year?:number; weight:number};
export type Landscape = {primary:string; secondary:string; stops:Landmark[]; story?:StoryWorld};

function geometry(data:{vertices:number[];faces:number[]}) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(data.vertices,3));
  geo.setIndex(data.faces);
  geo.computeVertexNormals();
  return geo;
}

export function memoryLandscape(scene:THREE.Scene, plan:Landscape, seed:number,
  targets:THREE.Object3D[], caption:(text:string,sub:string)=>THREE.Sprite) {
  const a = new THREE.Color(plan.primary), b = new THREE.Color(plan.secondary);
  const root = new THREE.Group();
  scene.add(root);
  const tau = 2*Math.PI;
  const story=plan.story??storyWorld(String(seed),plan.stops.map(s=>s.title),plan.primary,plan.secondary);
  const {kind,pace}=story;
  let state = story.seed || 11;
  const rand = () => ((state = (Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const azimuth=(seed%91)/91*tau+.155;
  const light=new THREE.Vector3(Math.sin(azimuth),[.32,.08,-.25,.46,.12][kind],Math.cos(azimuth)).normalize();
  const time={value:0};
  const set=scenery(root,story,a,b,rand);
  const vertexShader=`varying vec3 v;
    void main(){vec4 p=modelMatrix*vec4(position,1.);v=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`;
  const atmosphere=`varying vec3 v; uniform vec3 a,b,sunDir; uniform float t,exposure;
    float hash21(vec2 p){
      vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
      q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);
    }
    float noise2(vec2 p){
      vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),
        mix(hash21(i+vec2(0,1)),hash21(i+1.),f.x),f.y);
    }
    vec3 skyLight(vec3 d){
      float s=max(0.,dot(d,sunDir));
      vec3 horizon=mix(vec3(.47,.31,.235),b,.17);
      vec3 c=mix(horizon,vec3(.009,.026,.076),smoothstep(.02,.65,d.y));
      vec2 p=d.xz/(.14+max(0.,d.y))*2.+vec2(.009*t,0.);
      float cloud=noise2(p)*.55+.26*noise2(p*2.4)+.13*noise2(p*5.)+.06*noise2(p*13.);
      c=mix(c,mix(vec3(.055,.073,.115),vec3(.94,.54,.31),s*s),smoothstep(.44,.76,cloud)*.67);
      c+=a*.11*exp(-9.*abs(d.y-.34-.05*sin(d.x*7.+.08*t)));
      return exposure*(c+vec3(1.,.64,.32)*(.32*pow(s,14.)+.48*pow(s,420.)+3.*smoothstep(.99979,.99987,s)));
    }`;
  const output=`
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
  const uniforms={exposure:{value:[1,.24,.013,.8,.09][kind]},a:{value:a},b:{value:b},sunDir:{value:light},t:time};
  const sky=new THREE.Mesh(new THREE.SphereGeometry(125,48,32),new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,uniforms,vertexShader,
    fragmentShader:atmosphere+`void main(){gl_FragColor=vec4(skyLight(normalize(v-cameraPosition)),1.);`+output
  }));
  sky.renderOrder=-20;
  root.add(sky);
  // Periodic multi-scale ridges, with shared heights across the longitude seam.
  const rockColor=new THREE.Color("#162438"),snow=new THREE.Color("#d9e4fa");
  const dawn=new THREE.Color("#ffd1a2"),haze=new THREE.Color("#647793").lerp(b,.13);
  const layers=kind===0?[32,48,72]:kind===3?[65]:[];
  layers.forEach((radius,j)=>{
    const n=512,rows=24;
    const geo=new THREE.PlaneGeometry(1,1,n,rows);
    const pos=geo.attributes.position;
    const fields=[12,24,48,96,192,384].map(count=>Array.from({length:count},rand));
    const sample=(u:number)=>fields.reduce((sum,values,k)=>{
      const f=u*values.length,index=Math.floor(f);
      return sum+Math.pow(.58,k)*THREE.MathUtils.lerp(values[index%values.length],values[(index+1)%values.length],f-index);
    },0);
    for(let i=0;i<=n;i++){
      const u=i/n,angle=u*tau;
      const record=plan.stops[Math.floor((u%1)*plan.stops.length)];
      const height=(.48+sample(u))*(2.1+j*4)+Math.min(2,Math.log2(1+(record?.weight??0))*.28);
      for(let k=0;k<=rows;k++){
        const f=k/rows,idx=k*(n+1)+i;
        const r=radius+(1-f)*10+2*sample(u+f*.024);
        const y=height*(1-f)-2.3*f+(i===n?0:rand()-.5)*Math.sin(f*Math.PI)*.84;
        pos.setXYZ(idx,Math.sin(angle)*r,y,Math.cos(angle)*r);
        if(i===n)pos.setY(idx,pos.getY(idx-n));
      }
    }
    geo.computeVertexNormals();
    const colors=new Float32Array(pos.count*3),normal=new THREE.Vector3(),c=new THREE.Color();
    for(let i=0;i<pos.count;i++){
      normal.fromBufferAttribute(geo.attributes.normal,i);
      if(normal.y<0)normal.negate();
      const warmth=Math.max(0,normal.dot(light));
      const ice=THREE.MathUtils.smoothstep(pos.getY(i)+normal.y*6+rand()*1.6,11,15);
      c.copy(rockColor).lerp(snow,ice).multiplyScalar(.35+warmth*.83+rand()*.12)
        .lerp(dawn,warmth*warmth*.22)
        .lerp(haze,.05+j*.15+.2*Math.exp(-.48*Math.max(0,pos.getY(i))));
      c.toArray(colors,i*3);
    }
    geo.setAttribute("color",new THREE.BufferAttribute(colors,3));
    const ridge=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,fog:false}));
    root.add(ridge);
    const mirror=ridge.clone();
    mirror.scale.y=-1;mirror.position.y=-3.6;root.add(mirror);
  });
  // Ragged, drooping boughs break up silhouettes against the mist.
  const bough=new THREE.ConeGeometry(1,1,13,5,true);
  const branch=bough.attributes.position;
  for(let i=0;i<branch.count;i++){
    const spread=i%2?.54+rand()*.27:1+rand()*.34;
    branch.setXYZ(i,branch.getX(i)*spread,branch.getY(i)-.13*spread,branch.getZ(i)*spread);
  }
  const trees=new THREE.InstancedMesh(bough,new THREE.MeshBasicMaterial({color:"#102632"}),1860);
  const pivot=new THREE.Object3D();
  for(let i=0;i<620;i++){
    const angle=rand()*tau,r=28+rand()*6,h=.6+rand()*2.9;
    for(let tier=0;tier<3;tier++){
      pivot.position.set(r*Math.sin(angle),-1.76+h*(.26+.21*tier),r*Math.cos(angle));
      const w=h*(.175-.038*tier);
      pivot.rotation.y=rand()*tau;pivot.scale.set(w,h*.62,w);pivot.updateMatrix();trees.setMatrixAt(3*i+tier,pivot.matrix);
    }
  }
  if(kind===0)root.add(trees);else{trees.geometry.dispose();trees.material.dispose()}
  const lake=new THREE.Mesh(new THREE.CircleGeometry(93,96),new THREE.ShaderMaterial({
    uniforms,vertexShader,transparent:true,depthWrite:false,
    fragmentShader:atmosphere+`void main(){
      vec3 d=normalize(v-cameraPosition);
      vec2 p=v.xz;
      float waves=noise2(p*vec2(1.7,8.)+t*.23)+.45*noise2(p*vec2(7.,24.)-t*.53)-.73;
      vec3 reflected=reflect(d,normalize(vec3(.035*waves,1.,.08*waves)));
      float edge=pow(1.-abs(d.y),3.);
      vec3 water=mix(vec3(.006,.032,.052),skyLight(reflected),.12+edge*.32);
      water+=mix(a,b,.5+.5*sin(p.x*.36))*.16*pow(max(0.,waves+.4),4.);
      gl_FragColor=vec4(water,.95-.46*edge);`+output
  }));
  lake.rotation.x=-Math.PI/2;lake.position.y=-1.8;lake.renderOrder=-2;root.add(lake);
  const sun=new THREE.DirectionalLight("#ffdbb1",2.3);
  sun.position.copy(light).multiplyScalar(50);root.add(sun);
  root.add(new THREE.HemisphereLight("#c1ddff","#355178",1.15));
  const rock=geometry(arch.stone),rim=geometry(arch.ring),lines=geometry(arch.light);
  const inner=geometry(arch.halo094),outer=geometry(arch.halo136);
  const shapes=[rock,rim,lines,inner,outer];
  if(kind!==0){
    for(const g of shapes)g.dispose();
    shapes.length=0;
    const tube=(r:number,w:number,n:number)=>new THREE.TorusGeometry(r,w,8,n).translate(0,1.49,0);
    if(kind===1)shapes.push(new THREE.BoxGeometry(.32,3.8,.6).translate(-1.4,1.4,0),
      new THREE.BoxGeometry(.32,4.6,.6).translate(1.4,1.6,0),tube(1.16,.054,4));
    if(kind===2)shapes.push(tube(1.38,.105,80),tube(1.74,.046,80),tube(1.12,.026,80));
    if(kind===3)shapes.push(tube(1.39,.18,12),tube(1.23,.08,12),tube(1.04,.021,36));
    if(kind===4)shapes.push(new THREE.CylinderGeometry(2,1.5,.48,48).translate(0,-.06,0),tube(1.51,.12,8),tube(1.29,.039,8));
  }
  const gates=plan.stops.map((stop,i)=>{
    const mark=signature(stop.title+"|"+stop.year+"|"+story.key);
    const angle=((i+.24*(mark%101/100-.5))/plan.stops.length)*tau+(seed%91)/91*tau;
    const distance=18+(mark%51)/10;
    const color=a.clone().lerp(b,stop.room===6?.86:.12);
    const gate=new THREE.Group();
    gate.position.set(Math.sin(angle)*distance,-.45,Math.cos(angle)*distance);
    gate.lookAt(0,-.45,0);
    const scale=.91+.14*Math.min(4,Math.log2(1+stop.weight));
    gate.scale.setScalar(scale);
    const stone=new THREE.MeshStandardMaterial({color:color.clone().multiplyScalar(.38),metalness:.36,
      flatShading:false,roughness:.72,emissive:color,emissiveIntensity:.045});
    const neon=new THREE.MeshBasicMaterial({color:color.clone().multiplyScalar(1.65),side:THREE.DoubleSide});
    for(const [index,shape] of shapes.entries()) {
      const mesh=new THREE.Mesh(shape,index<2?stone:neon);
      gate.add(mesh);
    }
    neon.transparent=true;
    const window=new THREE.Mesh(new THREE.CircleGeometry(.93,32),
      new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide,opacity:.2,transparent:true,depthWrite:false}));
    window.position.y=1.49;gate.add(window);
    const emblem=new THREE.Group();emblem.position.set(0,1.49,.12);gate.add(emblem);
    const gem=new THREE.Mesh(new THREE.IcosahedronGeometry(.31+(mark%8)*.024,0),stone);
    emblem.add(gem);
    const count=3+mark%9;
    const pins=new THREE.OctahedronGeometry(.065);
    for(let j=0;j<count;j++){
      const pin=new THREE.Mesh(pins,neon);
      pin.position.set(.72*Math.cos(tau*j/count),.72*Math.sin(tau*j/count),0);emblem.add(pin);
    }
    const name=caption(stop.title,stop.year?String(stop.year):stop.room===6?"In their words":"Evidence");
    name.position.set(0,4.1,0);gate.add(name);
    const hit=new THREE.Mesh(new THREE.BoxGeometry(3.8,4.8,1),new THREE.MeshBasicMaterial({visible:false}));
    hit.position.y=1.9;gate.add(hit);targets.push(hit);
    hit.userData={pick:stop.room,record:stop.record,landmark:true,title:stop.title};
    root.add(gate);
    const eye=gate.position.clone().multiplyScalar(1-8.5/distance).setY([1.28,1.78,.86,1.12,1.55][kind]);
    const target=gate.position.clone().setY(.78);
    return {eye,target,gate,hit,stop,window,neon,emblem,mark};
  });
  return {
    gates,
    time(year:number|null) {
      for(const {gate,hit,stop} of gates){
        gate.visible=year===null||!stop.year||stop.year<=year;
        hit.layers.mask=gate.visible?1:0;
      }
    },
    update(clock:number,inside:boolean){
      root.visible=!inside;
      const t=clock*pace;
      set.update(t);
      time.value=seed%100+t;
      gates.forEach(({window,neon,emblem,mark},i)=>{
        emblem.rotation.z=t*(mark%2?1:-1)*(.17+mark%11*.024);
        emblem.rotation.y=Math.sin(t*.9+i)*.48;
        emblem.scale.setScalar(1+.075*Math.sin(t*(1.1+kind*.37)+i));
        window.material.opacity=.16+.07*Math.sin(clock*1.4+i);
        neon.opacity=.8+.18*Math.sin(clock+i);
      });
    },
    dispose(){set.dispose();trees.dispose();if(!gates.length)for(const g of shapes)g.dispose();}
  };
}
