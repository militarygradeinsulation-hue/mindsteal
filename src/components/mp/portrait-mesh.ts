import * as T from "three";

type Shape={points:number[][];triangles:number[]};

// Isolate the pinned vision runtime from the application, storage and vault.
// Only transient pixels cross the channel. No face templates are persisted.
export async function fitPortrait(src:string,signal:AbortSignal){
  const img=new Image();
  img.src=src;
  await img.decode();
  if(signal.aborted)throw Error("closed");
  const canvas=document.createElement("canvas");
  const ratio=Math.min(1,1200/Math.max(img.width,img.height));
  canvas.width=Math.max(1,Math.round(img.width*ratio));
  canvas.height=Math.max(1,Math.round(img.height*ratio));
  const ctx=canvas.getContext("2d")!;
  ctx.drawImage(img,0,0,canvas.width,canvas.height);
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
  const frame=document.createElement("iframe");
  frame.sandbox.add("allow-scripts");
  frame.hidden=true;
  frame.src="/portrait-mesh.html";
  const channel=new MessageChannel();
  const shape=await new Promise<Shape>((resolve,reject)=>{
    const timer=setTimeout(()=>finish(false),24000);
    const abort=()=>finish(false);
    function finish(result:Shape|false|null){
      clearTimeout(timer);
      signal.removeEventListener("abort",abort);
      channel.port1.close();frame.remove();
      if(!result)return reject(Error(result===null?"single":"offline"));
      const {points,triangles}=result;
      if(!Array.isArray(points)||points.length!==468||!points.every(p=>Array.isArray(p)&&p.length===3&&p.every(n=>Number.isFinite(n)&&Math.abs(n)<3))||
        !Array.isArray(triangles)||triangles.length<1800||triangles.length>4000||triangles.length%3||
        !triangles.every(i=>Number.isInteger(i)&&i>=0&&i<468))return reject(Error("mesh"));
      resolve(result);
    }
    signal.addEventListener("abort",abort,{once:true});
    channel.port1.onmessage=e=>finish(e.data);
    frame.onload=()=>frame.contentWindow?.postMessage(pixels,"*",[channel.port2]);
    document.body.appendChild(frame);
  }).catch(error=>{
    if(signal.aborted||error.message==="single")throw error;
    return {points:[],triangles:[]};
  });
  return {canvas,shape};
}

export function portraitScene(fit:Awaited<ReturnType<typeof fitPortrait>>,color:string,brain:T.BufferGeometry){
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,100);
  camera.position.z=45;
  scene.background=new T.Color("#030915");
  // Keep the entire photograph on a closed grid. Landmarks contribute depth only.
  const aspectPhoto=fit.canvas.width/fit.canvas.height;
  const geo=new T.PlaneGeometry(1,1/aspectPhoto,96,96);
  const pos=geo.attributes.position, uv=geo.attributes.uv;
  for(let i=0;i<pos.count;i++){
    let sum=0,weight=.22;
    for(const [x,y,z] of fit.shape.points){
      const dx=x-uv.getX(i),dy=(1-y-uv.getY(i))/aspectPhoto;
      const k=Math.max(0,1-(dx*dx+dy*dy)*95)**3;
      sum-=k*z;weight+=k;
    }
    pos.setZ(i,T.MathUtils.clamp(sum/weight,-.1,.1)*.58);
  }
  const texture=new T.CanvasTexture(fit.canvas);
  texture.colorSpace=T.SRGBColorSpace;
  const face=new T.Mesh(geo,new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,toneMapped:false}));
  const plate=new T.Group();plate.add(face);scene.add(plate);
  const halo=new T.Mesh(new T.PlaneGeometry(2.4,2.4),new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{tint:{value:new T.Color(color)}},
    vertexShader:`varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;uniform vec3 tint;void main(){
      float r=length(p);
      gl_FragColor=vec4(tint,.44*exp(-5.*r*r)+.08*exp(-100.*abs(r-.65)));
      #include <colorspace_fragment>
    }`
  }));
  halo.position.z=-2;scene.add(halo);
  const rim=new T.Mesh(new T.PlaneGeometry(1.009,1.009/aspectPhoto),new T.MeshBasicMaterial({color,transparent:true,depthWrite:false}));
  rim.position.z=-.085;plate.add(rim);
  face.renderOrder=2;rim.renderOrder=1;
  const dots=new T.Points(brain,new T.PointsMaterial({size:.014,color,vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false}));
  dots.material.color.lerp(new T.Color("white"),.72);
  scene.add(dots);
  return {
    draw(renderer:T.WebGLRenderer,aspect:number,yaw:number,zoom:number){
      const el=renderer.domElement,small=matchMedia("(max-height:530px)").matches;
      const reserve=small?0:Math.min(.6,150/Math.max(1,el.clientHeight));
      camera.left=-aspect;camera.right=aspect;camera.updateProjectionMatrix();
      const width=Math.min(aspect*(small?1.06:1.74),1.8*(1-reserve)*aspectPhoto);
      plate.position.set(small?-.38*aspect:0,reserve,0);
      plate.scale.setScalar(width*(1+.35*zoom));
      plate.rotation.y=yaw*.13*(1-zoom);
      halo.position.set(plate.position.x,reserve,-2);
      halo.scale.setScalar(Math.min(aspect,1-reserve)*1.9);
      face.material.opacity=1-T.MathUtils.smoothstep(zoom,.14,.42);
      rim.material.opacity=.65*face.material.opacity;
      plate.visible=zoom<.42;
      dots.visible=zoom>=.42;
      dots.position.copy(plate.position);
      dots.material.opacity=T.MathUtils.smoothstep(zoom,.42,.54);
      dots.scale.setScalar(Math.min(aspect,1-reserve)*(.56+4*(Math.max(0,zoom-.57)**2)));
      dots.rotation.y=yaw+.85*zoom;
      renderer.render(scene,camera);
    },
    dispose(){
      texture.dispose();geo.dispose();face.material.dispose();dots.material.dispose();
      for(const m of [rim,halo]){m.geometry.dispose();m.material.dispose()}
    }
  };
}
