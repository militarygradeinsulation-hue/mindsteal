import {describe,expect,it} from "vitest";
import {anchoredOffset,pinchTransform,separatedMarkers} from "./scene-interactions";

describe("shared scene navigation",()=>{
  it("keeps selected markers ahead of overlapping nearby records",()=>{
    const markers=[{id:"near",x:100,y:100,depth:2},{id:"selected",x:105,y:104,depth:0},{id:"other",x:200,y:200,depth:1},{id:"outside",x:3,y:90,depth:10}];
    const accepted=separatedMarkers(markers,{width:320,height:300,top:60,distance:42,limit:8},p=>p.id==="selected"?0:1);
    expect(accepted.map(p=>p.id)).toEqual(["selected","other"]);
  });
  it("never puts markers beneath reserved UI or beyond the limit",()=>{
    const markers=[{x:90,y:20,depth:5},{x:90,y:100,depth:1},{x:160,y:100,depth:2},{x:250,y:100,depth:0}];
    expect(separatedMarkers(markers,{width:320,height:300,top:60,bottom:30,distance:40,limit:2},()=>0)).toEqual([markers[2],markers[1]]);
  });
  it("keeps a screen point fixed at the cursor while zooming",()=>{
    const center={x:200,y:150},anchor={x:280,y:210},pan={x:12,y:-8},ratio=1.6;
    const next=anchoredOffset(pan,anchor,center,ratio);
    expect(center.x+next.x+(anchor.x-center.x-pan.x)*ratio).toBeCloseTo(anchor.x);
    expect(center.y+next.y+(anchor.y-center.y-pan.y)*ratio).toBeCloseTo(anchor.y);
    expect(anchoredOffset(pan,anchor,center,1)).toEqual(pan);
  });
  it("supports simultaneous pinch zoom and midpoint movement",()=>{
    const result=pinchTransform({x:10,y:20},{x:30,y:20},{x:0,y:20});
    expect(result).toEqual({ratio:3,anchor:{x:5,y:20},translation:{x:10,y:0}});
  });
});
