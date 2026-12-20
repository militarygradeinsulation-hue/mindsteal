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
  canvas.width=canvas.height=384;
  const ctx=canvas.getContext("2d")!;
  ctx.drawImage(img,0,0,384,384);
  const pixels=ctx.getImageData(0,0,384,384);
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
  });
  return {canvas,shape};
}

export function portraitScene(fit:Awaited<ReturnType<typeof fitPortrait>>,color:string,brain:T.BufferGeometry){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(40,1,.01,60);
  scene.background=new T.Color("#030915");
  const group=new T.Group();scene.add(group);
  const {points,triangles}=fit.shape;
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.Float32BufferAttribute(points.flatMap(([x,y,z])=>[x,-y,-z]),3));
  geo.setAttribute("uv",new T.Float32BufferAttribute(points.flatMap(([x,y])=>[x,1-y]),2));
  geo.setIndex(triangles);
  geo.center();geo.computeBoundingBox();
  const size=geo.boundingBox!.getSize(new T.Vector3());
  const s=2.65/Math.max(.01,size.y);
  geo.scale(s,s,s);
  geo.translate(0,-.38,1.02);
  geo.computeVertexNormals();
  const texture=new T.CanvasTexture(fit.canvas);
  texture.colorSpace=T.SRGBColorSpace;
  const face=new T.Mesh(geo,new T.MeshBasicMaterial({map:texture,side:T.DoubleSide,transparent:true,depthWrite:false}));
  const grid=new T.LineSegments(new T.WireframeGeometry(geo),new T.LineBasicMaterial({color,transparent:true,depthWrite:false}));
  face.renderOrder=3;grid.renderOrder=4;
  group.add(face,grid);
  const skull=new T.Mesh(new T.SphereGeometry(1.1,34,24),
    new T.MeshBasicMaterial({color,wireframe:true,transparent:true,opacity:.08,depthWrite:false}));
  skull.position.set(0,.35,-.04);skull.scale.set(.97,1.26,1.18);group.add(skull);
  const dots=new T.Points(brain,new T.PointsMaterial({size:.017,color,transparent:true,opacity:.8,blending:T.AdditiveBlending,depthWrite:false}));
  dots.position.set(0,.78,-.12);dots.scale.setScalar(.68);group.add(dots);
  return {
    draw(renderer:T.WebGLRenderer,aspect:number,yaw:number,zoom:number){
      group.rotation.y=yaw*(1-zoom);
      camera.aspect=aspect;camera.updateProjectionMatrix();
      camera.position.set(0,.78*zoom,(5.9/Math.min(1,aspect*1.35))*(1-zoom)+.46*zoom);
      face.material.opacity=1-T.MathUtils.smoothstep(zoom,.04,.53);
      grid.material.opacity=(.09+.44*Math.sin(Math.PI*zoom))*(1-T.MathUtils.smoothstep(zoom,.45,.75));
      skull.material.opacity=.085*(1-zoom);
      renderer.render(scene,camera);
    },
    dispose(){
      texture.dispose();geo.dispose();face.material.dispose();grid.geometry.dispose();grid.material.dispose();
      skull.geometry.dispose();skull.material.dispose();dots.material.dispose();
    }
  };
}
