export type ConstellationNode={id:string;title:string;category:string;color:string;weight:number};
export type ConstellationEdge={a:string;b:string;kind:string;dashed?:boolean};
export type ConstellationCluster={name:string;items:ConstellationNode[];color:string};
export type ConstellationLink={a:{n:ConstellationNode;cluster:number};b:{n:ConstellationNode;cluster:number};kind:string;dashed:boolean};
export type ConstellationGraph={clusters:ConstellationCluster[];nodeMap:Map<string,{n:ConstellationNode;cluster:number}>;links:ConstellationLink[];bridges:{lo:number;hi:number;links:unknown[]}[];total:number;vertices:number};
export type ConstellationHandle={destroy():void;setSelected(id?:string):void;setRunning(value:boolean):void;reset():void;zoom(f:number):void};
export function buildConstellation(nodes:ConstellationNode[],edges:ConstellationEdge[]):ConstellationGraph;
export function mountConstellation(canvas:HTMLCanvasElement,graph:ConstellationGraph,options?:{selectedId?:string;running?:boolean;onSelect?:(id:string)=>void}):ConstellationHandle;
