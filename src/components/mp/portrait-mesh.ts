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
  // Keep the entire photograph on a closed grid. Use the fitted relief to separate facial movement from the background.
  const aspectPhoto=fit.canvas.width/fit.canvas.height;
  const geo=new T.PlaneGeometry(1,1/aspectPhoto,144,144);
  const pos=geo.attributes.position, uv=geo.attributes.uv;
  const closed=pos.clone(),turn=pos.clone(),nod=pos.clone();
  const points=fit.shape.points;
  const eyes=points.length?[[33,133,159,145],[362,263,386,374]].map(([left,right,top,bottom])=>{
    const x=(points[left][0]+points[right][0])/2,y=(points[top][1]+points[bottom][1])/2;
    const w=Math.abs(points[right][0]-points[left][0]),h=points[bottom][1]-points[top][1];
    return {x,y,w,h,slope:(points[right][1]-points[left][1])/(points[right][0]-points[left][0]||1)};
  }).filter(e=>e.w>.034&&e.w<.32&&e.h*1/aspectPhoto>.006&&e.h/aspectPhoto<e.w*.65&&Math.abs(e.slope)<.55):[];
  const nose=points[1]??[.5,.5],span=points.length?Math.abs(points[454][0]-points[234][0]):.46;
  const radius=T.MathUtils.clamp(span*.75,.22,.52);
  for(let i=0;i<pos.count;i++){
    let sum=0,weight=.22;
    for(const [x,y,z] of fit.shape.points){
      const dx=x-uv.getX(i),dy=(1-y-uv.getY(i))/aspectPhoto;
      const k=Math.max(0,1-(dx*dx+dy*dy)*95)**3;
      sum-=k*z;weight+=k;
    }
    const x=uv.getX(i),y=1-uv.getY(i);
    const r=Math.hypot(x-nose[0],(y-nose[1])*.82/aspectPhoto)/radius;
    const mask=(1-T.MathUtils.smoothstep(r,.12,1.1))*T.MathUtils.smoothstep(Math.min(x,y,1-x,1-y),0,.12);
    const z=.12*mask+T.MathUtils.clamp(sum/weight,-.08,.08)*.67;
    pos.setZ(i,z);
    turn.setXYZ(i,z*.29,0,0);
    nod.setXYZ(i,0,z*.17,0);
    let lid=0;
    if(eyes.length===2)for(const e of eyes){
      const dx=x-e.x,dy=y-e.y-e.slope*dx;
      const influence=(1-T.MathUtils.smoothstep(Math.abs(dx)/e.w,.22,.55))*
        (1-T.MathUtils.smoothstep(Math.abs(dy)/e.h,.48,1.45));
      lid+=.88*(dy-.18*e.h)*influence/aspectPhoto;
    }
    closed.setXYZ(i,0,lid,0);
  }
  geo.morphTargetsRelative=true;
  geo.morphAttributes.position=[turn,nod,closed];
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
  // Feather the perimeter, preserving the full image through the eye and hair line.
  const mask=document.createElement("canvas");mask.width=mask.height=256;
  const ctx=mask.getContext("2d")!,fade=ctx.createRadialGradient(128,128,100,128,128,169);
  fade.addColorStop(0,"white");fade.addColorStop(1,"black");
  ctx.fillStyle=fade;ctx.fillRect(0,0,256,256);
  const alpha=new T.CanvasTexture(mask);face.material.alphaMap=alpha;
  face.renderOrder=2;
  const orbit=new T.Group();scene.add(orbit);
  const sparks=new T.BufferGeometry(),coords=[],colors=[];
  const tint=new T.Color(color);
  for(let i=0;i<920;i++){
    const angle=i*2.399963,r=.56+.085*Math.sin(i*12.7)+.022*Math.cos(angle*9);
    coords.push(Math.cos(angle)*r,Math.sin(angle)*r/aspectPhoto,.15*Math.sin(angle*3+i*.03));
    colors.push(...tint.clone().lerp(new T.Color("white"),(i%11)/15).toArray());
  }
  sparks.setAttribute("position",new T.Float32BufferAttribute(coords,3));
  sparks.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  const motes=new T.Points(sparks,new T.PointsMaterial({vertexColors:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending,size:1.65,sizeAttenuation:false}));
  orbit.add(motes);
  const dots=new T.Points(brain,new T.PointsMaterial({size:.014,color,vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false}));
  dots.material.color.lerp(new T.Color("white"),.72);
  scene.add(dots);
  return {
    draw(renderer:T.WebGLRenderer,aspect:number,yaw:number,zoom:number,t:number,pitch:number){
      const el=renderer.domElement,small=matchMedia("(max-height:530px)").matches;
      const reserve=small?0:Math.min(.6,150/Math.max(1,el.clientHeight));
      camera.left=-aspect;camera.right=aspect;camera.updateProjectionMatrix();
      const width=Math.min(aspect*(small?1.06:1.74),1.8*(1-reserve)*aspectPhoto);
      plate.position.set(small?-.38*aspect:0,reserve,0);
      const breathe=Math.sin(1.62*t);
      const side=Math.sin(1.15*t)*.39+.1*Math.sin(2.21*t);
      const look=T.MathUtils.clamp(yaw+side,-1.35,1.35);
      const lift=T.MathUtils.clamp(pitch+.22*breathe,-1,1);
      const blink=Math.abs((t+2.7)%4.6-4.1);
      const weights=face.morphTargetInfluences!;
      weights[0]=look;weights[1]=lift;
      weights[2]=1-T.MathUtils.smoothstep(blink,.023,.145);
      plate.scale.setScalar(width*(1+.35*zoom+.012*breathe));
      plate.rotation.set(-lift*.16,look*.24*(1-zoom),.014*Math.sin(.97*t));
      orbit.position.copy(plate.position);
      orbit.scale.copy(plate.scale);
      orbit.rotation.set(.14*Math.sin(t),-.28*look,.16*t);
      motes.material.opacity=.65+.23*breathe;
      orbit.visible=zoom<.42;
      halo.position.set(plate.position.x,reserve,-2);
      halo.scale.setScalar(Math.min(aspect,1-reserve)*1.9);
      face.material.opacity=1-T.MathUtils.smoothstep(zoom,.14,.42);
      motes.material.opacity*=face.material.opacity;
      plate.visible=zoom<.42;
      dots.visible=zoom>=.42;
      dots.position.copy(plate.position);
      dots.material.opacity=T.MathUtils.smoothstep(zoom,.42,.54);
      dots.scale.setScalar(Math.min(aspect,1-reserve)*(.56+4*(Math.max(0,zoom-.57)**2)));
      dots.rotation.y=yaw+.85*zoom+.35*t;
      halo.material.uniforms.tint.value.set(color).multiplyScalar(1+.3*breathe);
      renderer.render(scene,camera);
    },
    dispose(){
      texture.dispose();geo.dispose();face.material.dispose();dots.material.dispose();
      alpha.dispose();for(const m of [motes,halo]){m.geometry.dispose();m.material.dispose()}
    }
  };
}
