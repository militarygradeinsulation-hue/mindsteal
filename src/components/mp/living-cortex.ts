import {brainSDF} from "@/lib/mindprint/brain-network/brainGeometry";

// Sample the existing anatomical field once. Surface nets share one vertex per
// boundary cell. A small software depth buffer keeps the same view without WebGL.
const step=.045, nx=111, ny=94, nz=79, plane=nx*ny;
const {sin,cos,abs,max,min,hypot}=Math;
function fold(x:number,y:number,z:number){
  if(y<-.8)return x>.32?.018*sin(y*85+x*4+sin(z*7)):0;
  const a=x*8+1.6*sin(5*y+sin(z*5))+sin(z*7+y*4);
  const b=y*9+1.9*sin(4*z+x*3)+.8*cos(x*7-y*2);
  const c=z*8+1.3*sin(5*x+cos(y*7));
  const t=sin(a)*cos(b)+sin(b)*cos(c)+sin(c)*cos(a)+.19*sin(x*19+z*8-y*11);
  return .124*Math.exp(-t*t*8)-.036*min(1,abs(t));
}
function* sculpt(){
  const field=new Float32Array(plane*nz),ids=new Int32Array(field.length);
  const coords:number[]=[],normals:number[]=[],triangles:number[]=[],shade:number[]=[];
  for(let k=0;k<nz;k++){
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
      const x=(i-55)*step,y=(j-47)*step,z=(k-39)*step;
      const d=brainSDF(x,y,z,false);
      field[k*plane+j*nx+i]=abs(d)<.21?d+fold(x,y,z):d;
    }
    if(k%2===0)yield;
  }
  const offsets=[0,1,nx,nx+1,plane,plane+1,plane+nx,plane+nx+1];
  const stride=[1,nx,plane];
  for(let k=1;k<nz-2;k++){
    for(let j=1;j<ny-2;j++)for(let i=1;i<nx-2;i++){
      const base=k*plane+j*nx+i;
      let mask=0;
      for(let c=0;c<8;c++)if(field[base+offsets[c]]<0)mask|=1<<c;
      if(mask===0||mask===255)continue;
      let x=0,y=0,z=0,u=0,v=0,w=0,count=0;
      for(let c=0;c<8;c++){
        const n=base+offsets[c],a=field[n];
        u+=field[n+1]-field[n-1];v+=field[n+nx]-field[n-nx];w+=field[n+plane]-field[n-plane];
        for(let d=0;d<3;d++){
          if(c&(1<<d))continue;
          const b=field[n+stride[d]];
          if((a<0)===(b<0))continue;
          const f=a/(a-b);count++;
          x+=(c&1)+(d===0?f:0);y+=((c>>1)&1)+(d===1?f:0);z+=((c>>2)&1)+(d===2?f:0);
        }
      }
      const id=coords.length/3;
      ids[base]=id;
      x=(i-55+x/count)*step;y=(j-47+y/count)*step;z=(k-39+z/count)*step;
      coords.push(x,y,z);
      const norm=hypot(u,v,w)||1;
      normals.push(u/norm,v/norm,w/norm);
      shade.push(max(.18,min(1,1-fold(x,y,z)*7)));
      for(let d=0;d<3;d++){
        if((field[base]<0)===(field[base+stride[d]]<0))continue;
        const m=stride[(d+1)%3],n=stride[(d+2)%3];
        const a=ids[base-m],b=ids[base-m-n],c=ids[base-n];
        triangles.push(id,a,b,id,b,c);
      }
    }
    if(k%7===0)yield;
  }
  return {p:new Float32Array(coords),n:new Float32Array(normals),faces:new Int32Array(triangles),shade:new Float32Array(shade)};
}
type Mesh=ReturnType<typeof sculpt> extends Generator<unknown,infer T,unknown>?T:never;
let cached:Mesh|undefined;
export function livingCortex(ready:()=>void){
  const build=sculpt();
  let job=0;
  function advance(){
    if(cached){ready();return}
    const start=performance.now();
    do{
      const next=build.next();
      if(next.done){cached=next.value;ready();return}
    }while(performance.now()-start<6);
    job=requestAnimationFrame(advance);
  }
  if(!cached)job=requestAnimationFrame(advance);
  const tile=document.createElement("canvas"),g=tile.getContext("2d")!;
  const size=matchMedia("(max-width: 650px)").matches?352:512;
  tile.width=tile.height=size;
  const im=g.createImageData(size,size),pixels=im.data,depth=new Float32Array(size*size);
  let screen=new Float32Array(0),last="",rendered=false;
  function paint(ctx:CanvasRenderingContext2D,x:number,y:number,scale:number,angle:number,time:number,accent:string,phase:number,progress:number){
    if(!cached||!g)return false;
    const {p,n,faces,shade}=cached;
    const stamp=[Math.floor(time*13),accent,phase].join("/");
    if(!rendered||last!==stamp){
      last=stamp;rendered=true;
      const co=cos(angle),si=sin(angle),s=size/5;
      if(screen.length!==p.length*2)screen=new Float32Array(p.length*2);
      pixels.fill(0);depth.fill(-10);
      const tint=parseInt(accent.slice(1),16),red=tint>>16,green=tint>>8&255,blue=tint&255;
      for(let i=0;i<p.length;i+=3){
        const a=p[i],b=p[i+1],c=p[i+2],j=i*2;
        const xx=a*co-c*si,zz=a*si+c*co;
        screen[j]=size/2+s*xx;screen[j+1]=size/2-s*b;screen[j+2]=zz;
        const u=n[i]*co-n[i+2]*si,v=n[i+1],w=n[i]*si+n[i+2]*co;
        const light=max(0,-.51*u+.72*v+.47*w),rim=(1-abs(w))**3;
        const spec=max(0,-.31*u+.44*v+.84*w)**22;
        const ao=shade[i/3],base=(.23+.75*light)*ao;
        const wave=sin(time*1.8+phase+2.8*a+2*b+sin(4*c)+sin(b*5+a));
        const pulse=ao*(max(0,wave)**12*.72+max(0,cos(6*a-4*b+phase+time))**6*.23);
        const glint=spec*102*ao;
        screen[j+3]=190*base+rim*49+red*pulse+glint;
        screen[j+4]=152*base+rim*117+green*pulse+glint+12;
        screen[j+5]=151*base+rim*158+blue*pulse+glint+25;
      }
      for(let t=0;t<faces.length;t+=3){
        const a=faces[t]*6,b=faces[t+1]*6,c=faces[t+2]*6;
        const ax=screen[a],ay=screen[a+1],bx=screen[b],by=screen[b+1],cx=screen[c],cy=screen[c+1];
        const dx=bx-ax,dy=by-ay,ex=cx-ax,ey=cy-ay,det=dx*ey-dy*ex;
        if(abs(det)<.001)continue;
        const l=max(0,Math.ceil(min(ax,bx,cx))),r=min(size-1,max(ax,bx,cx)|0);
        const top=max(0,Math.ceil(min(ay,by,cy))),bottom=min(size-1,max(ay,by,cy)|0);
        for(let py=top;py<=bottom;py++)for(let px=l;px<=r;px++){
          const f=((px-ax)*ey-(py-ay)*ex)/det,h=((py-ay)*dx-(px-ax)*dy)/det,k=1-f-h;
          if(k<-.0001||f<-.0001||h<-.0001)continue;
          const index=py*size+px,d=k*screen[a+2]+f*screen[b+2]+h*screen[c+2];
          if(depth[index]>=d)continue;
          depth[index]=d;
          for(let ch=0;ch<3;ch++)pixels[index*4+ch]=k*screen[a+3+ch]+f*screen[b+3+ch]+h*screen[c+3+ch];
          pixels[index*4+3]=255;
        }
      }
      g.putImageData(im,0,0);
    }
    const width=5*scale;
    ctx.save();
    ctx.beginPath();ctx.rect(x-width/2,y+width*(.5-progress),width,width*progress);ctx.clip();
    ctx.drawImage(tile,x-width/2,y-width/2,width,width);
    ctx.restore();
    return true;
  }
  return {paint,dispose:()=>cancelAnimationFrame(job)};
}
