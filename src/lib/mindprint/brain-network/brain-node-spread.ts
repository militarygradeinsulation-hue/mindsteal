import * as THREE from "three";
import type { MindprintNode } from "./types";
import { fitNodeToBrainAnatomy } from "./brainGeometry";

/**
 * Stable repulsion in the illustrative brain scene. Spreads overlapping
 * evidence nodes while keeping them inside the anatomical volume.
 * A layout change NEVER changes evidence, sources, or semantic relationships.
 */
export function spreadBrainNodePositions(nodes: MindprintNode[]): Map<string, THREE.Vector3> {
  const ordered = [...nodes].sort((a, b) => a.id.localeCompare(b.id));
  const points = ordered.map(node => fitNodeToBrainAnatomy(node.x, node.y, node.z));
  // Shared layout for saved reports, new reports, and the public homepage.
  // Balanced positions are visual only: evidence and relationships are unchanged.
  let visualIndex = 0;
  for (let i = 0; i < ordered.length; i++) {
    if (ordered[i].significance === "Core") continue;
    const side = visualIndex % 2 === 0 ? -1 : 1;
    const column = Math.floor(visualIndex / 2) % 4;
    const row = Math.floor(visualIndex / 8) % 6;
    const x = side * (0.60 + column * 0.31);
    const y = -0.72 + row * 0.31;
    // Place both halves on the camera-facing cortical surface. Previously
    // many left-side dots were buried behind the wireframe and invisible.
    const z = 1.34;
    const p = fitNodeToBrainAnatomy(x, y, z);
    p.x = x;
    p.y = y;
    p.z = Math.max(1.04, p.z);
    points[i].copy(p);
    visualIndex++;
  }
  const original = points.map(p => p.clone());
  const coreIndex = ordered.findIndex(n => n.significance === "Core");
  const spacing = ordered.length <= 20 ? 0.51 : ordered.length <= 60 ? 0.40 : 0.28;
  for (let pass = 0; pass < 22; pass++) {
    const shifts = points.map(() => new THREE.Vector3());
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        const direction = new THREE.Vector3().subVectors(points[i], points[j]);
        let distance = direction.length();
        if (distance >= spacing) continue;
        if (distance < 0.0001) {
          const angle = (i * 1.618 + j * 2.399) % (2 * Math.PI);
          direction.set(Math.cos(angle), Math.sin(angle), Math.cos(angle * 1.7));
          distance = direction.length();
        }
        direction.multiplyScalar((spacing - distance) * 0.46 / Math.max(distance, 0.001));
        if (i !== coreIndex) shifts[i].add(direction);
        if (j !== coreIndex) shifts[j].sub(direction);
      }
    }
    for (let i = 0; i < points.length; i++) {
      if (i === coreIndex) continue;
      points[i].addScaledVector(shifts[i], 0.76);
      // Return gently towards its evidence-domain region; avoid an unrelated
      // force layout that would imply a different category or anatomical claim.
      points[i].lerp(original[i], 0.035);
      points[i].x = THREE.MathUtils.clamp(points[i].x, -1.98, 1.98);
      points[i].y = THREE.MathUtils.clamp(points[i].y, -1.27, 1.44);
      points[i].z = THREE.MathUtils.clamp(points[i].z, -1.21, 1.21);
      // Keep the deliberately front-facing nodes visible on both sides.
      points[i].z = Math.max(1.04, points[i].z);
    }
  }
  return new Map(ordered.map((node, i) => [node.id, points[i]]));
}
