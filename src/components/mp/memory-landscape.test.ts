import {storyWorld} from "./story-world";
import { it, expect } from "vitest";
import * as THREE from "three";
import { memoryLandscape } from "./memory-landscape";

it("ties Blender gateways to real room indices and time filters",()=>{
  const scene=new THREE.Scene(), picks:THREE.Object3D[]=[];
  const landscape=memoryLandscape(scene,{primary:"#ef4444",secondary:"#3b82f6",stops:[
    {title:"Started",room:1,record:9,year:2016,weight:3},
    {title:"Writing",room:6,record:5,weight:1}
  ]},90,picks,()=>new THREE.Sprite());
  expect(picks.map(p=>p.userData.record)).toEqual([9,5]);
  landscape.update(1,false);
  scene.updateMatrixWorld();
  const {eye,target}=landscape.gates[0];
  const ray=new THREE.Raycaster(eye,target.clone().sub(eye).normalize());
  expect(ray.intersectObjects(picks,false)[0].object).toBe(picks[0]);
  landscape.time(2015);
  expect(landscape.gates[0].gate.visible).toBe(false);
  expect(ray.intersectObjects(picks,false).some(h=>h.object===picks[0])).toBe(false);
  expect(landscape.gates[1].gate.visible).toBe(true);
  landscape.time(null);
  expect(landscape.gates[0].gate.visible).toBe(true);
  landscape.dispose();
});

it("keeps stories consistent and distinguishes people sharing a palette",()=>{
  const build=(id:string,lines:string[])=>storyWorld(id,lines,"#ef4444","#3b82f6");
  const lines=["lease","investment"];
  const one=build("a",lines);
  expect(build("a",["investment","lease","lease"])).toEqual(one);
  const other=build("b",lines);
  expect(other.seed).not.toBe(one.seed);
  expect(other.chord).not.toEqual(one.chord);
  for(const [kind,topic] of ["climbing","commercial","research","mentoring","concert"].entries()){
    const story=build("a",[topic]);
    expect(story.kind).toBe(kind);
    const scene=new THREE.Scene();
    const world=memoryLandscape(scene,{story,primary:"#ef4444",secondary:"#3b82f6",
      stops:[{room:1,record:4,title:topic,weight:1}]},story.seed,[],()=>new THREE.Sprite());
    world.update(1,false);
    const gate=world.gates[0];
    expect(gate.hit.userData.record).toBe(4);
    const phase=gate.emblem.rotation.z;
    world.update(2,false);
    expect(gate.emblem.rotation.z).not.toBe(phase);
    world.dispose();
  }
});
