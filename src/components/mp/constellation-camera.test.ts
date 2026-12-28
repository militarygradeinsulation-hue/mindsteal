import {afterEach,describe,expect,it,vi} from "vitest";
import {buildConstellation,mountConstellation,type ConstellationNode} from "./constellation-field.js";

const nodes:ConstellationNode[]=[
  {id:"a",title:"Record A",category:"Group A",group:"Group A",color:"#fff",weight:1},
  {id:"b",title:"Record B",category:"Group A",group:"Group A",color:"#fff",weight:1},
  {id:"c",title:"Record C",category:"Group B",group:"Group B",color:"#fff",weight:1},
];
const edges=[{a:"a",b:"c",kind:"Exact saved source"}];
function harness(){
  let now=40,frame:FrameRequestCallback|undefined;
  const labels:{text:string;x:number;y:number}[]=[];
  const listeners=new Map<string,(event:Record<string,unknown>)=>void>();
  const context=new Proxy({
    measureText:(text:string)=>({width:text.length*6}),
    createRadialGradient:()=>({addColorStop(){}}),
    fillText:(text:string,x:number,y:number)=>labels.push({text,x,y}),
  },{get(target,key){return Reflect.get(target,key)??(()=>{})}});
  vi.stubGlobal("window",{devicePixelRatio:1});
  vi.stubGlobal("document",{hidden:false});
  vi.stubGlobal("matchMedia",()=>({matches:false}));
  vi.stubGlobal("ResizeObserver",class{observe(){} disconnect(){}});
  vi.stubGlobal("requestAnimationFrame",(fn:FrameRequestCallback)=>{frame=fn;return 1;});
  vi.stubGlobal("cancelAnimationFrame",()=>{frame=undefined;});
  const canvas={getContext:()=>context,getBoundingClientRect:()=>({left:0,top:0,width:800,height:600}),width:800,height:600,
    setPointerCapture(){},addEventListener:(name:string,fn:(event:Record<string,unknown>)=>void)=>listeners.set(name,fn),
    removeEventListener:(name:string)=>listeners.delete(name)} as unknown as HTMLCanvasElement;
  function tick(){const cb=frame;labels.length=0;now+=40;cb?.(now);}
  function pointer(name:string,id:number,x:number,y:number){listeners.get(name)?.({button:0,pointerType:"touch",pointerId:id,clientX:x,clientY:y,preventDefault(){}});}
  return {canvas,tick,labels,pointer,listeners};
}
afterEach(()=>vi.unstubAllGlobals());

describe("constellation camera ownership",()=>{
  it("keeps zoom, center and orientation on actual node taps, inspector selection, animation and graph updates",()=>{
    const h=harness(),onSelect=vi.fn(),onGroupSelect=vi.fn();
    const original=buildConstellation(nodes,edges);
    const engine=mountConstellation(h.canvas,original,{running:false,onSelect,onGroupSelect});
    try{
      h.tick();
      engine.focusGroup("Group A");h.tick();
      // Deliberate pinch and orbit before selecting a record.
      h.pointer("pointerdown",1,300,240);h.pointer("pointerdown",2,500,240);
      h.pointer("pointermove",2,570,240);h.pointer("pointerup",2,570,240);h.pointer("pointerup",1,300,240);h.tick();
      h.pointer("pointerdown",1,400,300);h.pointer("pointermove",1,420,310);h.pointer("pointerup",1,420,310);h.tick();
      const pose=engine.getCamera();
      expect(pose.zoom).toBeGreaterThan(2.25);
      expect(pose.yaw).not.toBe(-.25);
      const label=h.labels.find(l=>l.text==="Record B")??h.labels.find(l=>l.text==="Record A");
      expect(label).toBeDefined();
      h.pointer("pointerdown",1,label!.x+2,label!.y);h.pointer("pointerup",1,label!.x+2,label!.y);h.tick();
      expect(onSelect).toHaveBeenCalledWith(label!.text==="Record B"?"b":"a");
      expect(engine.getCamera()).toEqual(pose);
      engine.setSelected("c");h.tick();
      expect(engine.getCamera()).toEqual(pose);
      expect(h.labels.some(l=>l.text==="Record C")).toBe(true);
      engine.setGroup("Group A");h.tick();
      expect(engine.getCamera()).toEqual(pose);
      engine.setSelected();h.tick();
      expect(engine.getCamera()).toEqual(pose);
      engine.setSelected("b");engine.setRunning(true);
      for(let i=0;i<8;i++)h.tick();
      expect(engine.getCamera()).toEqual(pose);
      engine.setRunning(false);
      // A reorder from a parent render cannot move the record anchors.
      const reordered=buildConstellation([...nodes].reverse(),edges);
      for(const id of ["a","b","c"]){
        expect(reordered.nodeMap.get(id)).toEqual(original.nodeMap.get(id));
      }
      engine.setGraph(reordered);h.tick();
      expect(engine.getCamera()).toEqual(pose);
      engine.setGraph(buildConstellation([...nodes,{...nodes[0],id:"d",title:"Record D"}],edges));h.tick();
      expect(engine.getCamera()).toEqual(pose);
      // Explicit focus is still possible; explicit overview is the only reset.
      engine.focusRecord("b");h.tick();
      expect(engine.getCamera().origin).not.toEqual(pose.origin);
      expect(engine.getCamera().zoom).toBeGreaterThanOrEqual(pose.zoom);
      engine.reset();h.tick();
      expect(engine.getCamera()).toEqual({yaw:-.25,pitch:.13,zoom:1,origin:[0,0,0]});
    }finally{engine.destroy()}
    expect(h.listeners.size).toBe(0);
  });
});
