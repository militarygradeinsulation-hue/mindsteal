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
