import * as THREE from "three";
import type { MindprintNode } from "./types";
import { brainSDF, fitNodeToBrainAnatomy } from "./brainGeometry";

/**
 * The anatomical brain is two hemispheres: negative Z and positive Z.
 * Spread nodes over the visible SUPERIOR cortex of BOTH hemispheres, not
 * across X columns on the positive-Z side as the old lateral view did.
 *
 * Stable hash-seeded candidate sampling produces an irregular, well-separated
 * layout without fabricated semantic/anatomical relationships. Display only:
 * source evidence and node connections are never changed.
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

/** Topmost actual cortical surface above a point in the X/Z plane. */
function superiorSurfaceY(x: number, z: number): number | null {
  let outside = 1.95;
  let previousDistance = brainSDF(x, outside, z, false);
  for (let step = 0; step < 44; step++) {
    const insideCandidate = outside - 0.085;
    const distance = brainSDF(x, insideCandidate, z, false);
    if (previousDistance > 0 && distance <= 0) {
      let inside = insideCandidate;
      for (let refine = 0; refine < 8; refine++) {
        const midpoint = (inside + outside) / 2;
        if (brainSDF(x, midpoint, z, false) <= 0) inside = midpoint;
        else outside = midpoint;
      }
      return inside;
    }
    outside = insideCandidate;
    previousDistance = distance;
  }
  return null;
}

function onSuperiorSurface(x: number, z: number, offset: number): THREE.Vector3 | null {
  const y = superiorSurfaceY(x, z);
  return y === null ? null : new THREE.Vector3(x, y + offset, z);
}

export function spreadBrainNodePositions(nodes: MindprintNode[]): Map<string, THREE.Vector3> {
  const ordered = [...nodes].sort((a, b) => a.id.localeCompare(b.id));
  if (!ordered.length) return new Map();

  const seed = hashText(ordered.map(node => node.id).join("|"));
  const random = seededRandom(seed);
  const results = new Map<string, THREE.Vector3>();
  const placed: THREE.Vector3[] = [];
  const sideCounts = { negative: 0, positive: 0 };

  // The central anchor is still a visible cortical node, assigned to its
  // original hemisphere whenever the source coordinates identify a side.
  for (const node of ordered) {
    if (node.significance !== "Core") continue;
    const side = node.z < 0 ? -1 : 1;
    const x = THREE.MathUtils.clamp(node.x, -1.25, 1.25);
    const z = side * THREE.MathUtils.clamp(Math.abs(node.z), 0.34, 0.92);
    const position = onSuperiorSurface(x, z, 0.045) ??
      onSuperiorSurface(0, side * 0.62, 0.045) ??
      fitNodeToBrainAnatomy(node.x, node.y, node.z);
    results.set(node.id, position);
    placed.push(position);
    if (position.z < 0) sideCounts.negative++;
    else sideCounts.positive++;
  }

  // Spread the most visible key concepts across both halves first, then
  // scatter secondary patterns throughout both hemispheres.
  const remaining = ordered
    .filter(node => node.significance !== "Core")
    .sort((a, b) =>
      Number(a.significance !== "High") - Number(b.significance !== "High") ||
      ((hashText(a.id) ^ seed) >>> 0) - ((hashText(b.id) ^ seed) >>> 0) ||
      a.id.localeCompare(b.id));

  const candidatesPerNode = ordered.length > 120 ? 26 : 48;
  for (const node of remaining) {
    const side = sideCounts.negative < sideCounts.positive ? -1 :
      sideCounts.positive < sideCounts.negative ? 1 :
      (random() < 0.5 ? -1 : 1);
    if (side < 0) sideCounts.negative++;
    else sideCounts.positive++;

    let best: THREE.Vector3 | null = null;
    let bestScore = -Infinity;
    let valid = 0;

    for (let attempt = 0; attempt < candidatesPerNode * 12 && valid < candidatesPerNode; attempt++) {
      // Sample independently on the two TRUE hemispheres (Z < 0 / Z > 0).
      const x = -2.12 + random() * 4.22;
      const z = side * (0.25 + random() * 1.23);
      const point = onSuperiorSurface(x, z, 0.025 + random() * 0.025);
      if (!point) continue;
      valid++;

      // Separate nodes in projected screen space (X/Z when viewed from above).
      // Random score variation prevents another forced-looking grid.
      let nearest = Infinity;
      for (const other of placed) {
        nearest = Math.min(nearest, Math.hypot(point.x - other.x, point.z - other.z));
      }
      const score = Math.min(nearest, 1.0) + random() * 0.14 -
        (nearest < 0.20 ? 0.25 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = point;
      }
    }

    const point = best ??
      onSuperiorSurface(0, side * 0.65, 0.05) ??
      fitNodeToBrainAnatomy(node.x, node.y, node.z);
    results.set(node.id, point);
    placed.push(point);
  }

  return new Map(ordered.map(node => [node.id, results.get(node.id)!]));
}
