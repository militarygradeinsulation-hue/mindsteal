import * as T from "three";
import type { StoryWorld } from "./story-world";

export function scenery(root:T.Group,story:StoryWorld,a:T.Color,b:T.Color,random:()=>number){
  const group=new T.Group();root.add(group);
  const instances:T.InstancedMesh[]=[];
  const pivot=new T.Object3D();
  const tau=2*Math.PI;
  const tint=a.clone().lerp(b,(story.key%101)/100);
  const white=new T.Color("#ffe7bd");
  function batch(geo:T.BufferGeometry,count:number,lit=false){
    const mesh=new T.InstancedMesh(geo,lit?new T.MeshBasicMaterial({fog:false}):new T.MeshStandardMaterial({roughness:.76,fog:false}),count);
    instances.push(mesh);group.add(mesh);
    return (i:number,angle:number,r:number,y:number,xs:number,ys:number,zs:number,color:T.Color)=>{
      pivot.position.set(r*Math.sin(angle),y,r*Math.cos(angle));
      pivot.rotation.set(0,angle,0);pivot.scale.set(xs,ys,zs);pivot.updateMatrix();
      mesh.setMatrixAt(i,pivot.matrix);mesh.setColorAt(i,color);
    };
  }
  const night=new T.Color("#101d34");
  if(story.kind===1){
    const count=168+story.seed%63;
    const tower=batch(new T.BoxGeometry(),count),floors=batch(new T.BoxGeometry(),count*12,true);
    for(let i=0;i<count;i++){
      const u=i/count*tau,r=32+random()*32;
      const h=3+random()**2*24+Math.sin(u*6)*2,w=1.4+random()*3;
      tower(i,u,r,h/2-1.8,w,h,w,night.clone().lerp(tint,random()*.18));
      for(let j=0;j<12;j++)floors(i*12+j,u,r-w/2-.02,h*(j+.7)/12-1.8,
        w*(.26+random()*.65),.045+random()*.064,.04,tint.clone().lerp(white,random()).multiplyScalar(.18+random()));
    }
  }else if(story.kind===2){
    const satellites=4+story.seed%6;
    const sphere=new T.SphereGeometry(1,48,32);
    for(let i=0;i<satellites;i++){
      const angle=i*tau/satellites+story.seed%13*.03;
      const planet=new T.Mesh(sphere,new T.MeshStandardMaterial({color:a.clone().lerp(b,random()),fog:false,roughness:.96}));
      planet.position.set(Math.sin(angle)*63,12+random()*14,Math.cos(angle)*63);
      planet.scale.setScalar(3+random()*8);group.add(planet);
      for(let j=0;j<3;j++){
        const ring=new T.Mesh(new T.RingGeometry(1.23+j*.18,1.28+j*.19,96),
          new T.MeshBasicMaterial({color:white,side:T.DoubleSide,transparent:true,opacity:.38-j*.08,fog:false}));
        ring.rotation.set(1.25,0,0);planet.add(ring);
      }
      planet.rotation.z=angle*.74;
    }
    const stars=new Float32Array(3000*3);
    for(let i=0;i<stars.length;i+=3){
      const u=random()*tau,r=80+random()*13;
      stars.set([Math.cos(u)*r,random()*64-5,Math.sin(u)*r],i);
    }
    group.add(new T.Points(new T.BufferGeometry().setAttribute("position",new T.BufferAttribute(stars,3)),new T.PointsMaterial({size:.12,fog:false,color:"#dbf4ff"})));
  }else if(story.kind===3){
    const trunk=batch(new T.CylinderGeometry(.32,.88,1,9),180);
    const canopy=batch(new T.IcosahedronGeometry(1,1),720);
    for(let i=0;i<180;i++){
      const u=i*tau/180,r=28+random()*26,h=6+13*random();
      trunk(i,u,r,h*.5-1.8,1,h,1,new T.Color("#352534"));
      for(let j=0;j<4;j++)canopy(i*4+j,u+.09*random(),r+random()*3,h-3+random()*4,
        2+random()*3,1+random()*3,3,new T.Color("#205745").lerp(tint,.3*random()));
    }
  }else if(story.kind===4){
    const rows=10+story.seed%9;
    const stands=batch(new T.CylinderGeometry(1,1,1,120,1,true),rows);
    const lights=batch(new T.BoxGeometry(),rows*160,true);
    for(let j=0;j<rows;j++){
      const r=32+j*1.45;
      stands(j,0,0,j*.85-1.35,r,.9,r,night);
      for(let i=0;i<160;i++)lights(j*160+i,i*tau/160,r-.25,j*.85-1.05,
        .28+random()*.6,.14,.12,tint.clone().lerp(white,random()).multiplyScalar(random()*1.4));
    }
    for(const mesh of instances)if(!Array.isArray(mesh.material))mesh.material.side=T.DoubleSide;
  }
  const dust=new Float32Array(1600*3);
  for(let i=0;i<dust.length;i+=3){
    const angle=random()*tau,r=15+random()*19;
    dust.set([Math.sin(angle)*r,random()*19-1,Math.cos(angle)*r],i);
  }
  const fireflies=new T.Points(new T.BufferGeometry().setAttribute("position",new T.BufferAttribute(dust,3)),
    new T.PointsMaterial({color:tint.clone().lerp(white,.64),size:.045,transparent:true,opacity:.74,depthWrite:false}));
  root.add(fireflies);
  return {
    update(t:number){
      if(story.kind===2)group.rotation.y=t*.012;
      fireflies.rotation.y=t*[.009,-.014,.018,-.022,.03][story.kind];
      fireflies.position.y=Math.sin(t*.69)*.43;
    },
    dispose(){instances.forEach(m=>m.dispose())}
  };
}
