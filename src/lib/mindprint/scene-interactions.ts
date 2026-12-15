export type ScreenPoint = { x: number; y: number };
type ProjectedPoint = ScreenPoint & { depth: number };

type MarkerBounds = {
  width: number;
  height: number;
  top?: number;
  bottom?: number;
  side?: number;
  distance: number;
  limit: number;
};

/** Prefer selected/linked records and then front-facing records. No overlapping hit targets. */
export function separatedMarkers<T extends ProjectedPoint>(
  points: readonly T[],
  bounds: MarkerBounds,
  priority: (point: T) => number,
): T[] {
  const {width,height,top=18,bottom=18,side=18,distance,limit}=bounds;
  const result:T[]=[];
  for(const point of [...points].sort((a,b)=>priority(a)-priority(b)||b.depth-a.depth)){
    if(result.length>=limit)break;
    if(!Number.isFinite(point.x)||!Number.isFinite(point.y)||point.x<side||point.x>width-side||point.y<top||point.y>height-bottom)continue;
    if(result.some(other=>Math.hypot(other.x-point.x,other.y-point.y)<distance))continue;
    result.push(point);
  }
  return result;
}

/** Preserve the world point under the cursor/fingers, including clamped zoom. */
export function anchoredOffset(pan:ScreenPoint,anchor:ScreenPoint,center:ScreenPoint,ratio:number):ScreenPoint {
  if(!Number.isFinite(ratio)||ratio<=0)return pan;
  return {x:anchor.x-center.x-(anchor.x-center.x-pan.x)*ratio,y:anchor.y-center.y-(anchor.y-center.y-pan.y)*ratio};
}

export function pinchTransform(before:ScreenPoint,after:ScreenPoint,other:ScreenPoint){
  const previousDistance=Math.max(8,Math.hypot(before.x-other.x,before.y-other.y));
  const nextDistance=Math.max(8,Math.hypot(after.x-other.x,after.y-other.y));
  return {ratio:nextDistance/previousDistance,anchor:{x:(before.x+other.x)/2,y:(before.y+other.y)/2},translation:{x:(after.x-before.x)/2,y:(after.y-before.y)/2}};
}
