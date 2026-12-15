/** Adapted from Main.dc.html and Cockpit.dc.html in the supplied Mindprint project.
 * These are illustrative spatial layouts. They are not anatomical measurements,
 * predicted emotions, or estimated chances of agreement. */
export type Point={x:number;y:number;z:number};
export type BrainShell={n:number;P:Float32Array;N:Float32Array;G:Float32Array;K:Uint8Array};
export function seededRandom(a:number){return ()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function ell(x:number,y:number,z:number,cx:number,cy:number,cz:number,rx:number,ry:number,rz:number){
  const a=(x-cx)/rx,b=(y-cy)/ry,c=(z-cz)/rz;
  return (Math.sqrt(a*a+b*b+c*c)-1)*Math.min(rx,ry,rz);
}
function smin(a:number,b:number,k:number){const h=Math.max(0,Math.min(1,.5+.5*(b-a)/k));return b*(1-h)+a*h-k*h*(1-h);}
function parts(x:number,y:number,z:number){
  const az=Math.abs(z);
  let c=ell(x,y,az,.42,.06,.31,.56,.46,.34);
  c=smin(c,ell(x,y,az,-.15,.2,.34,.6,.46,.37),.12);
  c=smin(c,ell(x,y,az,-.74,-.03,.28,.36,.34,.29),.12);
  c=smin(c,ell(x,y,az,.06,-.33,.42,.5,.21,.22),.06);
  c=Math.max(c,.025-az);
  const cb=ell(x,y,az,-.58,-.47,.22,.3,.19,.27);
  const ax=-.2,ay=-.36,bx=-.1,by=-.62,pax=x-ax,pay=y-ay;
  const h=Math.max(0,Math.min(1,(pax*bx+pay*by)/(bx*bx+by*by)));
  return [c,cb,Math.hypot(pax-bx*h,pay-by*h,z)-.12];
}
export const brainSdf=(x:number,y:number,z:number)=>Math.min(...parts(x,y,z));
let cached:BrainShell|undefined;
/** Original Main artboard uses 8,200 surface points, normals and groove shading. */
export function brainShell():BrainShell{
  if(cached)return cached;
  const count=8200,r=seededRandom(11),e=.002,P=new Float32Array(count*3),N=new Float32Array(count*3),G=new Float32Array(count),K=new Uint8Array(count);
  let n=0;
  for(let i=0;i<count*3&&n<count;i++){
    let x=-1.15+2.2*r(),y=-1+1.85*r(),z=-.85+1.7*r();
    for(let k=0;k<5;k++){
      const d=brainSdf(x,y,z);if(Math.abs(d)<.0015)break;
      const gx=brainSdf(x+e,y,z)-d,gy=brainSdf(x,y+e,z)-d,gz=brainSdf(x,y,z+e)-d,l=Math.hypot(gx,gy,gz)||1;
      x-=d*gx/l;y-=d*gy/l;z-=d*gz/l;
    }
    if(Math.abs(brainSdf(x,y,z))>.004||y<-.95)continue;
    const gx=brainSdf(x+e,y,z)-brainSdf(x-e,y,z),gy=brainSdf(x,y+e,z)-brainSdf(x,y-e,z),gz=brainSdf(x,y,z+e)-brainSdf(x,y,z-e),l=Math.hypot(gx,gy,gz)||1;
    const pr=parts(x,y,z),part=pr[2]<=Math.min(pr[0],pr[1])+1e-4?2:pr[1]<=pr[0]?1:0,az=Math.abs(z);
    const wx=x+.08*Math.sin(9*y+5*az),wy=y+.08*Math.sin(8*x+6*az);
    const g=part===1?Math.sin(48*y+6*x):part===2?-.2:Math.sin(30*wx+5*Math.sin(7*wy+2*az)+3*Math.sin(11*wy-4*wx));
    P.set([x,y,z],n*3);N.set([gx/l,gy/l,gz/l],n*3);G[n]=g;K[n]=part;n++;
  }
  return cached={n,P,N,G,K};
}
export function snapToBrain(x:number,y:number,side=1):Point{
  const px=Math.max(-.88,Math.min(.82,x)),py=Math.max(-.4,Math.min(.53,y));
  let best=0,dist=Infinity;
  const b=brainShell();
  // Select a nearby actual surface point rather than projecting onto an invented ellipsoid.
  for(let i=0;i<b.n;i++){
    const k=i*3,xx=b.P[k],yy=b.P[k+1],zz=b.P[k+2];
    if(zz*side<.1)continue;
    const d=(xx-px)**2+(yy-py)**2+.1*(Math.abs(zz)-.64)**2;
    if(d<dist){dist=d;best=k;}
  }
  return {x:b.P[best],y:b.P[best+1],z:b.P[best+2]+side*.045};
}
export function curveBetween(a:Point,b:Point):Point[]{
  const mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:(a.z+b.z)/2},len=Math.hypot(mid.x,mid.y,mid.z)||1;
  const c={x:mid.x+mid.x/len*.28,y:mid.y+mid.y/len*.28+.12,z:mid.z+mid.z/len*.28+.08};
  return Array.from({length:25},(_,i)=>{const t=i/24,v=1-t;return {x:v*v*a.x+2*v*t*c.x+t*t*b.x,y:v*v*a.y+2*v*t*c.y+t*t*b.y,z:v*v*a.z+2*v*t*c.z+t*t*b.z};});
}
export const cockpitX=(z:number)=>3*Math.sin(z/30);
export function cockpitHeight(x:number,z:number){const d=x-cockpitX(z);return 9*(1-Math.exp(-d*d/260))+.8*Math.sin(.33*x)*Math.cos(.19*z)+.45*Math.sin(.8*x+.37*z)-.9;}
