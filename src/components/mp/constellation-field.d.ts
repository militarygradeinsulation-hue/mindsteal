import type {ZoneHit} from "@/lib/mindprint/brain-zones";
export type ConstellationNode={id:string;title:string;category:string;color:string;weight:number;group?:string;zones?:ZoneHit[]};
export type ConstellationEdge={a:string;b:string;kind:string;dashed?:boolean};
export type ConstellationCluster={name:string;items:ConstellationNode[];color:string};
export type ConstellationLink={a:{n:ConstellationNode;cluster:number};b:{n:ConstellationNode;cluster:number};kind:string;dashed:boolean};
export type ConstellationGraph={clusters:ConstellationCluster[];nodeMap:Map<string,{n:ConstellationNode;cluster:number}>;links:ConstellationLink[];bridges:{lo:number;hi:number;links:unknown[]}[];total:number;vertices:number};
export type ConstellationTelemetry={signals:number;zoom:number;fps:number};
export type ConstellationCamera={yaw:number;pitch:number;zoom:number;origin:number[]};
export type ConstellationHandle={destroy():void;setSelected(id?:string):void;setGroup(name:string):void;setGraph(graph:ConstellationGraph):void;getCamera():ConstellationCamera;setRunning(value:boolean):void;reset():void;zoom(f:number):void;focusRecord(id:string):void;focusGroup(name:string):void;setIntensity(value:number):void};
export function buildConstellation(nodes:ConstellationNode[],edges:ConstellationEdge[]):ConstellationGraph;
export function mountConstellation(canvas:HTMLCanvasElement,graph:ConstellationGraph,options?:{selectedId?:string;running?:boolean;onSelect?:(id:string)=>void;onGroupSelect?:(name:string)=>void;onInteraction?:(kind:"orbit"|"pinch"|"wheel"|"keyboard")=>void;onTelemetry?:(value:ConstellationTelemetry)=>void}):ConstellationHandle;

