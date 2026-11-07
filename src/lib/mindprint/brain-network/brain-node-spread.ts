import * as THREE from "three";
import type { MindprintNode } from "./types";
import { brainSDF, fitNodeToBrainAnatomy } from "./brainGeometry";

/**
 * Stable, organic, camera-visible layout for Mindprint nodes.
 *
 * Cast rays toward the viewer and sample the real anatomical brain SDF,
 * instead of placing dots on fixed rows, columns, or an artificial z plane.
 * Best-candidate sampling covers the whole silhouette without over-crowding.
 * The seed depends on sorted node IDs: re-render, reordering and selection do
 * not move a person's nodes. This modifies display geometry ONLY.
 */
function hashText(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash = Math.imul(hash ^ value.charCodeAt(i), 16777619);
  }
  return hash >>> 0;
}

function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Frontmost intersection of the real brain surface at screen-space x/y. */
function frontalSurfaceZ(x: number, y: number): number | null {
  let outerZ = 1.72;
  let outerDistance = brainSDF(x, y, outerZ, false);
  for (let step = 0; step < 20; step++) {
    const innerZ = outerZ - 0.09;
    const innerDistance = brainSDF(x, y, innerZ, false);
    if (outerDistance > 0 && innerDistance <= 0) {
      let inside = innerZ;
      let outside = outerZ;
      for (let refine = 0; refine < 7; refine++) {
        const mid = (inside + outside) / 2;
        if (brainSDF(x, y, mid, false) <= 0) inside = mid;
        else outside = mid;
      }
      return inside;
    }
    outerZ = innerZ;
    outerDistance = innerDistance;
  }
  return null;
}

/**
 * Distribute visible semantic dots across the left/right, crown/base,
 * frontal/temporal/parietal/occipital and cerebellar portions of the brain.
 * Positions are intentionally irregular, not a lattice or evenly spaced grid.
 */
export function spreadBrainNodePositions(nodes: MindprintNode[]): Map<string, THREE.Vector3> {
  const ordered = [...nodes].sort((a, b) => a.id.localeCompare(b.id));
  if (!ordered.length) return new Map();

  const seed = hashText(ordered.map(node => node.id).join("|"));
  const random = seededRandom(seed);
  const results = new Map<string, THREE.Vector3>();
  const placed: THREE.Vector3[] = [];

  // Retain the meaningful x/y of the core, but bring it onto the visible
  // cortex rather than leaving it behind the wireframe.
  for (const node of ordered) {
    if (node.significance !== "Core") continue;
    const surface = frontalSurfaceZ(node.x, node.y);
    const point = surface === null
      ? fitNodeToBrainAnatomy(node.x, node.y, node.z)
      : new THREE.Vector3(node.x, node.y, surface + 0.025);
    results.set(node.id, point);
    placed.push(point);
  }

  // Hash-based assignment breaks the accidental correlation between category
  // order and spatial order. A saved report always keeps the same placements.
  const remaining = ordered
    .filter(node => node.significance !== "Core")
    .sort((a, b) =>
      ((hashText(a.id) ^ seed) >>> 0) - ((hashText(b.id) ^ seed) >>> 0) ||
      a.id.localeCompare(b.id));

  const choicesPerNode = nodes.length > 120 ? 22 : 40;
  for (const node of remaining) {
    let best: THREE.Vector3 | null = null;
    let bestScore = -Infinity;
    let validCandidates = 0;

    for (let attempt = 0; attempt < choicesPerNode * 12 && validCandidates < choicesPerNode; attempt++) {
      const x = -2.12 + random() * 4.19;
      const y = -1.77 + random() * 3.42;
      const surfaceZ = frontalSurfaceZ(x, y);
      if (surfaceZ === null) continue;
      validCandidates++;

      // Natural depth variation follows the brain's own folds. A small outward
      // offset keeps the burnt-orange dot visible above the white stencil.
      const point = new THREE.Vector3(x, y, surfaceZ + 0.015 + random() * 0.025);
      let nearest = Infinity;
      for (const other of placed) {
        nearest = Math.min(nearest, Math.hypot(point.x - other.x, point.y - other.y));
      }
      // Poisson-like separation, with deliberate seed-stable variation to
      // avoid another overly regular, tiled or symmetrical presentation.
      const score = Math.min(nearest, 1.0) + random() * 0.24 -
        (nearest < 0.22 ? 0.30 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = point;
      }
    }

    const point = best ?? fitNodeToBrainAnatomy(node.x, node.y, node.z);
    results.set(node.id, point);
    placed.push(point);
  }
  return new Map(ordered.map(node => [node.id, results.get(node.id)!]));
}
