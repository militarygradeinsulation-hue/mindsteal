import { clamp, faceMotion, type FaceExpression, type FaceState } from "./code-face-model";
type Motion = ReturnType<typeof faceMotion>;
type Point = {x:number;y:number;z:number;shade:number;glyph:string};
type Landmark = number[];
export type PhotoField = { points:Point[]; eyes:{x:number;y:number;rx:number;ry:number}[]; mouth?:{x:number;y:number;rx:number;ry:number} };
const g=(x:number,y:number,cx:number,cy:number,rx:number,ry:number)=>Math.exp(-(((x-cx)/rx)**2+((y-cy)/ry)**2));
const W=520,H=300,CX=260,CY=142,S=115;
const digit=(x:number,y:number)=>((Math.round(x*983)+Math.round(y*691))&1)===0?"0":"1";
function skull(x:number,y:number) {
  const width=.77-.24*clamp((y-.25)/.72)+.07*g(0,y,0,-.28,1,.4);
  const r=(x/width)**2+((y+.05)/1.04)**2;
  if(r>1)return null;
  const z=.60*Math.sqrt(1-r)+.30*g(x,y,0,.02,.14,.34)+.15*g(x,y,0,.18,.25,.16)
    +.11*(g(x,y,-.42,.04,.23,.24)+g(x,y,.42,.04,.23,.24))
    -.19*(g(x,y,-.31,-.19,.24,.13)+g(x,y,.31,-.19,.24,.13))
    +.14*g(x,y,0,.50,.29,.13)+.09*g(x,y,0,.75,.26,.21);
  return z;
}
const procedural:Point[]=[];
for(let j=0;j<76;j++)for(let i=0;i<66;i++){
  const x=(i-32.5)*.028,y=(j-37)*.032,z=skull(x,y);
  if(z===null)continue;
  const dx=(skull(x+.012,y)??z)-(skull(x-.012,y)??z),dy=(skull(x,y+.012)??z)-(skull(x,y-.012)??z);
  const light=clamp(.43-.85*dx/.024-.50*dy/.024,.11,.96);
  const lip=g(x,y,0,.47,.27,.052),eye=g(x,y,-.32,-.18,.18,.048)+g(x,y,.32,-.18,.18,.048);
  const shade=clamp(light*(1-.58*eye-.51*lip),.09,.97);
  procedural.push({x,y,z,shade,glyph:digit(x,y)});
}
function photoToField(image:HTMLCanvasElement, points:Landmark[]):PhotoField {
  const small=document.createElement("canvas");small.width=80;small.height=90;
  const ctx=small.getContext("2d",{willReadFrequently:true});if(!ctx)throw Error("canvas");
  const has=points.length===468;
  let left=0,top=0,right=1,bottom=1;
  if(has){
    const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
    left=clamp(Math.min(...xs)-.10);right=clamp(Math.max(...xs)+.10);
    top=clamp(Math.min(...ys)-.12);bottom=clamp(Math.max(...ys)+.08);
  }
  const cropW=Math.max(1,(right-left)*image.width),cropH=Math.max(1,(bottom-top)*image.height);
  const aspect=clamp(cropW/cropH,.45,1.25);
  const toX=(v:number)=>((v-left)/(right-left)-.5)*2*aspect;
  const toY=(v:number)=>((v-top)/(bottom-top)-.5)*2;
  ctx.drawImage(image,left*image.width,top*image.height,cropW,cropH,0,0,80,90);
  const pixels=ctx.getImageData(0,0,80,90).data,field:Point[]=[];
  for(let j=0;j<90;j++)for(let i=0;i<80;i++){
    const k=(j*80+i)*4,x=(i/79-.5)*2*aspect,y=(j/89-.5)*2;
    const lum=(.2126*pixels[k]+.7152*pixels[k+1]+.0722*pixels[k+2])/255;
    const fade=clamp((1.07-Math.hypot(x/aspect,y))*4);
    const shade=Math.pow(lum,.65)*fade*pixels[k+3]/255;
    if(shade<.055)continue;
    field.push({x,y,z:.25*Math.sqrt(Math.max(0,1-(x/aspect)**2-y*y)),shade,glyph:digit(x,y)});
  }
  const region=(a:number,b:number,c:number,d:number)=>{
    const px=(points[a][0]+points[b][0])/2,py=(points[c][1]+points[d][1])/2;
    return {x:toX(px),y:toY(py),rx:Math.max(.035,Math.abs(toX(points[a][0])-toX(points[b][0]))*.65),ry:Math.max(.025,Math.abs(toY(points[c][1])-toY(points[d][1]))*.9)};
  };
  return {points:field,eyes:has?[region(33,133,159,145),region(362,263,386,374)]:[],mouth:has?region(61,291,13,14):undefined};
}
export async function loadCodePortrait(src:string,signal:AbortSignal,onField:(field:PhotoField)=>void) {
  if(!/^data:image\/(jpeg|png|webp);base64,/i.test(src)&&!/^https:\/\//i.test(src))throw Error("Unsupported portrait");
  const image=new Image();image.crossOrigin="anonymous";image.referrerPolicy="no-referrer";image.src=src;
  await image.decode();if(signal.aborted)return;
  const canvas=document.createElement("canvas"),scale=Math.min(1,900/Math.max(image.width,image.height));
  canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
  const ctx=canvas.getContext("2d");if(!ctx)throw Error("canvas");
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
  onField(photoToField(canvas,[])); // immediate local glyph portrait; optional alignment enhances deformation
  try {
    const {fitPortrait}=await import("./portrait-mesh");
    if(signal.aborted)return;
    const fit=await fitPortrait(canvas.toDataURL("image/jpeg",.88),signal);
    if(!signal.aborted&&fit.shape.points.length===468)onField(photoToField(canvas,fit.shape.points));
  } catch { /* No mesh / blocked runtime: the photo remains readable as local glyphs. */ }
}
function path(ctx:CanvasRenderingContext2D,points:[number,number][],color:string,width=.6,close=false) {
  if(!points.length)return;ctx.beginPath();ctx.moveTo(...points[0]);for(const p of points.slice(1))ctx.lineTo(...p);
  if(close)ctx.closePath();ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
}
export function drawCodeFace(ctx:CanvasRenderingContext2D,t:number,state:FaceState,expression:FaceExpression,wordSeconds:number,photo:PhotoField|null,pointer:{x:number;y:number},reduced:boolean){
  const m=faceMotion(t,state,expression,wordSeconds,reduced);
  const yaw=m.yaw+(reduced?0:pointer.x*.21),pitch=m.tilt+(reduced?0:pointer.y*.08);
  const cy=Math.cos(yaw),sy=Math.sin(yaw);
  const project=(x:number,y:number,z:number):[number,number]=>{
    const q=x*cy+z*sy,depth=z*cy-x*sy;
    const k=1+depth*.13;
    return [CX+q*S*k,CY+(y+pitch*depth)*S*k];
  };
  ctx.fillStyle="#080808";ctx.fillRect(0,0,W,H);
  ctx.strokeStyle="#222426";ctx.lineWidth=.5;
  for(let x=20;x<W;x+=30){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke()}
  for(let y=10;y<H;y+=30){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke()}
  ctx.setLineDash([2,5]);ctx.strokeStyle="#444";ctx.beginPath();ctx.ellipse(CX,CY,110,128,0,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
  const geometry=photo?.points??procedural;
  ctx.font=photo?"4.5px monospace":"4.3px monospace";ctx.textAlign="center";ctx.textBaseline="middle";
  for(const p of geometry){
    let x=p.x,y=p.y,z=p.z,shade=p.shade;
    if(photo){
      for(const e of photo.eyes){const weight=g(x,y,e.x,e.y,e.rx,e.ry*2.5);y+=(e.y-y)*weight*m.blink*.9;shade*=1-weight*m.blink*.58}
      const a=photo.mouth;if(a){const weight=g(x,y,a.x,a.y,a.rx,a.ry*3.5);y+=(y-a.y)*weight*m.mouth*1.35;}
    }else{
      const eyes=g(x,y,-.32,-.18,.20,.08)+g(x,y,.32,-.18,.20,.08);
      y+=(-.045*m.brow)*eyes;
      shade*=1-.35*m.blink*eyes;
      y+=m.mouth*.11*g(x,y,0,.59,.4,.24);
      z+=.026*m.mouth*g(x,y,0,.51,.35,.22);
    }
    const [px,py]=project(x,y,z);
    const scan=(!reduced&&state!=="idle")?Math.exp(-(((py-(t*41)%H)/9)**2))*.23:0;
    const v=clamp(shade+scan,0,1);
    ctx.fillStyle="rgba(237,242,244,"+v.toFixed(2)+")";
    ctx.fillText(p.glyph,px,py);
  }
  if(!photo){
    const zAt=(x:number,y:number)=>skull(x,y)??.35, pt=(x:number,y:number)=>project(x,y,zAt(x,y)+.012);
    for(const side of [-1,1]){
      const ex=side*.32,ey=-.18,open=Math.max(.007,.047*(1-m.blink));
      const eye: [number,number][]=[];for(let i=0;i<=20;i++){const a=i*Math.PI/10;eye.push(pt(ex+Math.cos(a)*.15,ey+Math.sin(a)*open));}
      path(ctx,eye,"#e7ecee",.82,true);
      if(m.blink<.8){const [a,b]=pt(ex+pointer.x*.03,ey+pointer.y*.009);ctx.fillStyle=state==="speaking"?"#ff1d32":"#c7d0d4";ctx.beginPath();ctx.arc(a,b,2.5,0,Math.PI*2);ctx.fill();ctx.fillStyle="#080808";ctx.beginPath();ctx.arc(a,b,1.1,0,Math.PI*2);ctx.fill();}
      path(ctx,[pt(ex-.17,ey-.12-m.brow*.18),pt(ex,ey-.157-m.brow*.28),pt(ex+.17,ey-.105-m.brow*.18)],"#a7adb0",1.0);
      path(ctx,[pt(side*.13,.22),pt(side*.18,.30),pt(side*.075,.325)],"#c4c9cb",.6);
    }
    const mouth:[number,number][]=[];for(let i=0;i<=32;i++){const a=i*Math.PI/16;mouth.push(pt(Math.cos(a)*.25,.48+Math.sin(a)*(.014+.09*m.mouth)));}
    path(ctx,mouth,state==="speaking"?"#ff2939":"#d5dadd",.8,true);
    const outline:[number,number][]=[];for(let i=0;i<=80;i++){const a=i*Math.PI/40,y=-.05+1.04*Math.sin(a),width=.77-.24*clamp((y-.25)/.72)+.07*g(0,y,0,-.28,1,.4);outline.push(project(Math.cos(a)*width,y,.035));}
    path(ctx,outline,"rgba(255,255,255,.56)",.6,true);
    path(ctx,[project(-.30,.86,.05),project(-.31,1.07,.03),[CX-110,H-11],[CX-140,H-2]],"#b4b8bc",.6);
    path(ctx,[project(.30,.86,.05),project(.31,1.07,.03),[CX+110,H-11],[CX+140,H-2]],"#b4b8bc",.6);
  }
  const active=state==="processing"||state==="speaking",red="#ff1831";
  const label=(x:number,y:number,s:string,a="#b4b8ba")=>{ctx.fillStyle=a;ctx.font="9px monospace";ctx.textAlign="left";ctx.fillText(s,x,y)};
  const callouts:[number,number,string,number,number][]=[[CX-44,84,photo?"PHOTO FIELD":"GEOMETRY",30,58],[CX+45,120,"EXPRESSION",365,104],[CX+24,210,"OUTPUT",365,226]];
  for(const [x,y,txt,lx,ly] of callouts){const left=lx<260;path(ctx,[[x,y],[left?135:365,y],[left?135:365,ly],[left?30:490,ly]],"#929799",.55);ctx.fillStyle=red;ctx.fillRect(x-1.4,y-1.4,2.8,2.8);label(lx,ly-10,txt)}
  label(30,17,"MINDPRINT / CODE FACE","#e2e6e7");label(398,17,"SIMULATION",red);
  label(30,254,state.toUpperCase(),active?red:"#c6cbd0");label(365,254,expression.toUpperCase());
  ctx.strokeStyle="#4b4f51";ctx.strokeRect(30,266,110,18);ctx.strokeRect(365,266,124,18);
  for(let i=0;i<27;i++){const h=state==="speaking"?2+12*Math.abs(Math.sin(wordSeconds*14+i*.7)):state==="processing"?2+9*Math.abs(Math.sin(t*4+i*.46)):2;ctx.fillStyle=i%5===0&&active?red:"#dce1e4";ctx.fillRect(33+i*4,275-h/2,2,h)}
  for(let i=0;i<22;i++){ctx.fillStyle=active&&i<Math.floor((reduced ? .4 : (Math.sin(t*2)+1)/2)*22)?red:"#303438";ctx.fillRect(368+i*5.4,269,3.5,12)}
  // No data is invented here: these are visual speech/processing indicators, not a measured brain signal.
}
