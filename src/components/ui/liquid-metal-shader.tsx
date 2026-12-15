"use client";
import * as React from "react";
import { cn } from "@/lib/utils";
import styles from "./liquid-metal-shader-utils/liquid-metal-shader.module.css";

export type LiquidMetalShaderProps = Omit<React.ComponentPropsWithoutRef<"div">,"children"|"color"> & {
 baseColor?:string;distortion?:number;highlightColor?:string;interactive?:boolean;metalColor?:string;pixelRatio?:number;scale?:number;speed?:number;
};
const vertex = "attribute vec2 a_position; varying vec2 v_uv; void main(){v_uv=a_position*.5+.5;gl_Position=vec4(a_position,0.,1.);}";
export const liquidMetalFragmentShader = `
precision highp float;
varying vec2 v_uv;
uniform vec2 u_resolution;
uniform vec2 u_pointer;
uniform float u_pointer_strength;
uniform float u_time;
uniform float u_distortion;
uniform float u_scale;
uniform vec3 u_base;
uniform vec3 u_metal;
uniform vec3 u_highlight;
float hash21(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f);return mix(mix(hash21(i),hash21(i+vec2(1.,0.)),u.x),mix(hash21(i+vec2(0.,1.)),hash21(i+1.),u.x),u.y);}
float fbm(vec2 p){float v=0.,w=.52;mat2 r=mat2(.80,-.60,.60,.80);for(int i=0;i<4;i++){v+=noise(p)*w;p=r*p*2.03+17.17;w*=.5;}return v;}
float field(vec2 p,float t){
 vec2 d=vec2(t*.045,-t*.032);
 vec2 a=vec2(fbm(p*.72+d),fbm(p*.76+vec2(5.2,1.3)-d.yx));
 vec2 b=vec2(fbm(p*.78+a*2.7+vec2(1.7,9.2)+d*1.3),fbm(p*.74+a*2.5+vec2(8.3,2.8)-d*1.1));
 return fbm(p*.68+b*(2.75*u_distortion));
}
void main(){
 float aspect=u_resolution.x/max(u_resolution.y,1.);
 vec2 p=(v_uv-.5)*vec2(aspect,1.)*u_scale;
 vec2 pointer=(u_pointer-.5)*vec2(aspect,1.)*u_scale,delta=p-pointer;
 float falloff=exp(-dot(delta,delta)*2.6),dist=max(length(delta),.001);
 p+=(delta/dist)*falloff*u_distortion*.16*u_pointer_strength;
 float f=field(p,u_time);
 vec3 color=mix(vec3(0.),u_base,smoothstep(.18,.42,f));
 color=mix(color,u_metal,smoothstep(.38,.64,f)*.88);
 color=mix(color,u_highlight,smoothstep(.60,.82,f)*.94);
 float reflection=smoothstep(0.,.13,.13-abs(f-.51));
 color=mix(color,u_highlight,reflection*.12);
 color+=(hash21(gl_FragCoord.xy+floor(u_time*12.))-.5)*.004;
 float vignette=1.-smoothstep(.48,1.08,length((v_uv-.5)*vec2(.82,1.)));
 color*=.76+vignette*.24;
 gl_FragColor=vec4(clamp(color,0.,1.),1.);
}`;
const clamp=(v:number,min:number,max:number)=>Math.min(Math.max(v,min),max);
function rgb(v:string,fallback:string):[number,number,number]{const h=/^#[0-9a-f]{6}$/i.test(v)?v:fallback;return[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255) as [number,number,number];}
function compile(gl:WebGLRenderingContext,type:number,text:string){const shader=gl.createShader(type);if(!shader)return null;gl.shaderSource(shader,text);gl.compileShader(shader);if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){gl.deleteShader(shader);return null;}return shader;}
function createProgram(gl:WebGLRenderingContext){const v=compile(gl,gl.VERTEX_SHADER,vertex),f=compile(gl,gl.FRAGMENT_SHADER,liquidMetalFragmentShader);if(!v||!f)return null;const program=gl.createProgram();if(!program)return null;gl.attachShader(program,v);gl.attachShader(program,f);gl.linkProgram(program);gl.deleteShader(v);gl.deleteShader(f);if(!gl.getProgramParameter(program,gl.LINK_STATUS)){gl.deleteProgram(program);return null;}return program;}
const subscribe=(fn:()=>void)=>{const m=window.matchMedia("(prefers-reduced-motion: reduce)");m.addEventListener("change",fn);return()=>m.removeEventListener("change",fn);};
const reduced=()=>window.matchMedia("(prefers-reduced-motion: reduce)").matches;
export function LiquidMetalShader({baseColor="#1a1a1a",distortion=.6,highlightColor="#ffffff",interactive=true,metalColor="#ccd0e2",pixelRatio=1.4,scale=.92,speed=.72,className,style,...props}:LiquidMetalShaderProps){
 const el=React.useRef<HTMLDivElement>(null),canvas=React.useRef<HTMLCanvasElement>(null);
 const [available,setAvailable]=React.useState(true);
 const reduceMotion=React.useSyncExternalStore(subscribe,reduced,()=>true);
 const settings=React.useMemo(()=>({base:rgb(baseColor,"#1a1a1a"),metal:rgb(metalColor,"#ccd0e2"),highlight:rgb(highlightColor,"#ffffff"),distortion:clamp(distortion,0,1.5),interactive,pixelRatio:clamp(pixelRatio,.75,2),scale:clamp(scale,.6,2.4),speed:clamp(speed,0,1.5),reduceMotion}),[baseColor,metalColor,highlightColor,distortion,interactive,pixelRatio,scale,speed,reduceMotion]);
 const latest=React.useRef(settings);latest.current=settings;
 const wake=React.useRef<()=>void>(()=>{});
 React.useEffect(()=>{
  const root=el.current,screen=canvas.current;if(!root||!screen)return;
  const gl=screen.getContext("webgl",{alpha:false,antialias:false,depth:false,powerPreference:"low-power",preserveDrawingBuffer:false});
  if(!gl){setAvailable(false);return;}
  const program=createProgram(gl),buffer=gl.createBuffer();
  if(!program||!buffer){setAvailable(false);return;}
  const pos=gl.getAttribLocation(program,"a_position");
  const uni=(n:string)=>gl.getUniformLocation(program,n);
  const u={resolution:uni("u_resolution"),pointer:uni("u_pointer"),strength:uni("u_pointer_strength"),time:uni("u_time"),distortion:uni("u_distortion"),scale:uni("u_scale"),base:uni("u_base"),metal:uni("u_metal"),highlight:uni("u_highlight")};
  gl.useProgram(program);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
  let frame=0,visible=true,elapsed=0,last=performance.now();
  const pointer={x:.5,y:.5,strength:0,cx:.5,cy:.5,cs:0};
  const draw=(time:number)=>{
   frame=0;const s=latest.current,dt=Math.min(Math.max((time-last)/1000,0),.05);last=time;
   if(!s.reduceMotion)elapsed+=dt*s.speed;
   const rect=root.getBoundingClientRect(),ratio=Math.min(window.devicePixelRatio||1,s.pixelRatio);
   const w=Math.max(1,Math.round(rect.width*ratio)),h=Math.max(1,Math.round(rect.height*ratio));
   if(screen.width!==w||screen.height!==h){screen.width=w;screen.height=h;}
   gl.viewport(0,0,w,h);const ease=1-Math.exp(-dt*8);
   const strength=s.interactive&&!s.reduceMotion?pointer.strength:0;
   pointer.cx+=(pointer.x-pointer.cx)*ease;pointer.cy+=(pointer.y-pointer.cy)*ease;pointer.cs+=(strength-pointer.cs)*ease;
   gl.uniform2f(u.resolution,w,h);gl.uniform2f(u.pointer,pointer.cx,pointer.cy);gl.uniform1f(u.strength,pointer.cs);gl.uniform1f(u.time,elapsed);
   gl.uniform1f(u.distortion,s.distortion);gl.uniform1f(u.scale,s.scale);
   gl.uniform3fv(u.base,s.base);gl.uniform3fv(u.metal,s.metal);gl.uniform3fv(u.highlight,s.highlight);
   gl.drawArrays(gl.TRIANGLES,0,3);
   if(visible&&!s.reduceMotion&&(s.speed>0||Math.abs(pointer.cs-strength)>.001))frame=requestAnimationFrame(draw);
  };
  const invalidate=()=>{if(!frame&&visible)frame=requestAnimationFrame(draw);};
  wake.current=invalidate;
  const move=(event:PointerEvent)=>{if(!latest.current.interactive||latest.current.reduceMotion)return;const b=root.getBoundingClientRect();pointer.x=clamp((event.clientX-b.left)/Math.max(1,b.width),0,1);pointer.y=1-clamp((event.clientY-b.top)/Math.max(1,b.height),0,1);pointer.strength=1;invalidate();};
  const leave=()=>{pointer.strength=0;invalidate();};
  const lost=(event:Event)=>{event.preventDefault();if(frame)cancelAnimationFrame(frame);setAvailable(false);};
  const ro=new ResizeObserver(invalidate);ro.observe(root);
  const io=new IntersectionObserver(entries=>{visible=entries[0]?.isIntersecting??true;if(visible)invalidate();else if(frame){cancelAnimationFrame(frame);frame=0;}});io.observe(root);
  root.addEventListener("pointermove",move);root.addEventListener("pointerleave",leave);screen.addEventListener("webglcontextlost",lost);
  invalidate();setAvailable(true);
  return()=>{if(frame)cancelAnimationFrame(frame);ro.disconnect();io.disconnect();root.removeEventListener("pointermove",move);root.removeEventListener("pointerleave",leave);screen.removeEventListener("webglcontextlost",lost);wake.current=()=>{};gl.deleteBuffer(buffer);gl.deleteProgram(program);};
 },[]);
 React.useEffect(()=>wake.current(),[settings]);
 return <div ref={el} {...props} aria-hidden="true" data-webgl={available} data-slot="liquid-metal-shader" className={cn(styles.root,className)} style={{...style,backgroundColor:baseColor,"--liquid-metal-base":baseColor,"--liquid-metal-mid":metalColor,"--liquid-metal-highlight":highlightColor} as React.CSSProperties}><canvas ref={canvas} aria-hidden="true" className={styles.canvas}/></div>;
}
export default LiquidMetalShader;
