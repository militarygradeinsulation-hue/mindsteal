import * as THREE from "three";
import { arch } from "./memory-arch";

export type Landmark = {room:number; record:number; title:string; year?:number; weight:number};
export type Landscape = {primary:string; secondary:string; stops:Landmark[]};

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
  let state = seed || 11;
  const rand = () => ((state = (Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(104,48,32),
    new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,
      uniforms:{a:{value:a},b:{value:b},t:{value:seed%100}},
      vertexShader:`varying vec3 v;
        void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec3 v; uniform vec3 a,b; uniform float t;
        void main(){
          vec3 d=normalize(v);
          float x=atan(d.z,d.x);
          float band=.23+.075*sin(3.*x+t)+.036*sin(7.*x-2.*t);
          float curtain=exp(-12.*abs(d.y-band))*(.56+.22*sin(39.*x+t)+.12*cos(83.*x-t));
          vec3 tint=mix(a,b,.5+.5*cos(2.*x+t));
          vec3 c=vec3(.003,.008,.024)+tint*(.34*exp(-8.*abs(d.y))+.21*curtain);
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`}));
  root.add(sky);
  const mountains = new THREE.InstancedMesh(geometry(arch.peak),
    new THREE.MeshStandardMaterial({flatShading:true,roughness:.82,metalness:.16}),128);
  const pivot=new THREE.Object3D();
  for(let i=0;i<128;i++){
    const u=i*tau/64, r=(i<64?34:48)+rand()*4;
    const density=plan.stops[i%Math.max(1,plan.stops.length)]?.weight??1;
    pivot.position.set(r*Math.sin(u),-6,r*Math.cos(u));
    pivot.scale.set(4+rand()*5,7+rand()*(i<64?7:15)+Math.min(4,Math.log2(1+density)),6);
    pivot.rotation.y=rand()*tau;
    pivot.updateMatrix();
    mountains.setMatrixAt(i,pivot.matrix);
    mountains.setColorAt(i,a.clone().lerp(b,rand()).lerp(new THREE.Color("#223249"),.74));
  }
  root.add(mountains);
  const sun=new THREE.DirectionalLight(a.clone().lerp(new THREE.Color("white"),.68),2.2);
  sun.position.set(8,9,-12);root.add(sun);
  const rock=geometry(arch.stone),rim=geometry(arch.ring),lines=geometry(arch.light);
  const inner=geometry(arch.halo094),outer=geometry(arch.halo136);
  const gates=plan.stops.map((stop,i)=>{
    const angle=(i/plan.stops.length)*tau+(seed%91)/91*tau;
    const color=a.clone().lerp(b,stop.room===6?.86:.12);
    const gate=new THREE.Group();
    gate.position.set(Math.sin(angle)*20,-.45,Math.cos(angle)*20);
    gate.lookAt(0,-.45,0);
    const scale=.91+.14*Math.min(4,Math.log2(1+stop.weight));
    gate.scale.setScalar(scale);
    const stone=new THREE.MeshStandardMaterial({color:color.clone().multiplyScalar(.38),metalness:.36,
      flatShading:true,roughness:.46,emissive:color,emissiveIntensity:.045});
    const neon=new THREE.MeshBasicMaterial({color:color.clone().multiplyScalar(1.65),side:THREE.DoubleSide});
    for(const shape of [rock,rim,lines,inner,outer]) {
      const mesh=new THREE.Mesh(shape,shape===rock||shape===rim?stone:neon);
      gate.add(mesh);
    }
    const window=new THREE.Mesh(new THREE.CircleGeometry(.93,32),
      new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide,opacity:.2,transparent:true,depthWrite:false}));
    window.position.y=1.49;gate.add(window);
    const name=caption(stop.title,stop.year?String(stop.year):stop.room===6?"In their words":"Evidence");
    name.position.set(0,4.1,0);gate.add(name);
    const hit=new THREE.Mesh(new THREE.BoxGeometry(3.8,4.8,1),new THREE.MeshBasicMaterial({visible:false}));
    hit.position.y=1.9;gate.add(hit);targets.push(hit);
    hit.userData={pick:stop.room,record:stop.record,landmark:true,title:stop.title};
    root.add(gate);
    const eye=gate.position.clone().multiplyScalar(.72).setY(1.36);
    const target=gate.position.clone().setY(1.35);
    return {eye,target,gate,hit,stop,window,neon};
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
      sky.material.uniforms.t.value=seed%100+clock*.046;
      gates.forEach(({window,neon},i)=>{
        window.material.opacity=.16+.07*Math.sin(clock*1.4+i);
        neon.opacity=.8+.18*Math.sin(clock+i);
      });
    },
    dispose(){mountains.dispose();if(!gates.length)for(const g of [rock,rim,lines,inner,outer])g.dispose();}
  };
}
