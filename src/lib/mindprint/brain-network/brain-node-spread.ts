import * as THREE from "three";
import type { MindprintNode } from "./types";
import { brainSDF, fitNodeToBrainAnatomy } from "./brainGeometry";

/**
 * Seeded 3D volumetric layout for the anatomical brain.
 *
 * The hemispheres lie on negative and positive Z. Every non-core node is
 * sampled INSIDE the actual brain signed-distance field, with a mix of
 * shallow, middle and deep positions. No nodes are pinned to the superior
 * cortex, a front-facing plane or a regular grid.
 *
 * Only the presentation coordinates change. IDs, evidence, confidence,
 * categories and authored connections are never changed or inferred.
 */
function hashText(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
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

type Hemisphere = -1 | 1;
type DepthBand = readonly [number, number];

// Values are approximate distances inward from the real SDF surface.
// A third of the nodes deliberately sit well INSIDE the brain.
const DEPTH_BANDS: readonly DepthBand[] = [
  [0.055, 0.18],
  [0.18, 0.34],
  [0.34, 0.85],
];

function candidate(
  random: () => number,
  side: Hemisphere,
  band: number,
): { point: THREE.Vector3; depth: number } {
  // Target the thicker white-matter volume for deep nodes; the shallower
  // bands can span the entire brain including frontal and occipital edges.
  const deep = band === 2;
  const x = deep ? -1.45 + random() * 2.90 : -2.13 + random() * 4.26;
  const y = deep ? -0.70 + random() * 1.85 : -1.70 + random() * 3.32;
  const z = side * (deep ? 0.19 + random() * 0.91 : 0.13 + random() * 1.33);
  const point = new THREE.Vector3(x, y, z);
  return { point, depth: -brainSDF(x, y, z, false) };
}

export function spreadBrainNodePositions(nodes: MindprintNode[]): Map<string, THREE.Vector3> {
  const ordered = [...nodes].sort((a, b) => a.id.localeCompare(b.id));
  if (!ordered.length) return new Map();

  const seed = hashText(ordered.map(node => node.id).join("|"));
  const random = seededRandom(seed);
  const results = new Map<string, THREE.Vector3>();
  const placed: THREE.Vector3[] = [];
  let negative = 0;
  let positive = 0;

  // Preserve an existing core anchor where it was authored, while ensuring
  // it remains inside the actual brain. Other nodes use full volume sampling.
  for (const node of ordered) {
    if (node.significance !== "Core") continue;
    const point = fitNodeToBrainAnatomy(node.x, node.y, node.z);
    results.set(node.id, point);
    placed.push(point);
    if (point.z < 0) negative++;
    else positive++;
  }

  // Stable hash ordering avoids making the placement depend on array order.
  const remaining = ordered.filter(node => node.significance !== "Core").sort((a, b) =>
    Number(a.significance !== "High") - Number(b.significance !== "High") ||
    ((hashText(a.id) ^ seed) >>> 0) - ((hashText(b.id) ^ seed) >>> 0) ||
    a.id.localeCompare(b.id));

  remaining.forEach((node, index) => {
    // Actively populate BOTH actual hemispheres, even for sparse reports.
    const side: Hemisphere = negative < positive ? -1 : positive < negative ? 1 :
      random() < 0.5 ? -1 : 1;
    const bandIndex = index % DEPTH_BANDS.length;
    const [minimumDepth, maximumDepth] = DEPTH_BANDS[bandIndex];
    let best: THREE.Vector3 | null = null;
    let bestScore = -Infinity;
    let valid = 0;
    const wanted = nodes.length > 120 ? 24 : 40;
    const maxAttempts = bandIndex === 2 ? 900 : 600;

    for (let attempt = 0; attempt < maxAttempts && valid < wanted; attempt++) {
      const { point, depth } = candidate(random, side, bandIndex);
      if (depth < minimumDepth || depth > maximumDepth) continue;
      valid++;

      // Spread in actual THREE-DIMENSIONAL volume. A small random term
      // deliberately avoids a tiled, symmetrical or even-spacing appearance.
      let closest = Infinity;
      for (const other of placed) {
        closest = Math.min(closest, point.distanceTo(other));
      }
      const score = Math.min(closest, 1.1) + random() * 0.18 -
        (closest < 0.18 ? 0.35 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = point;
      }
    }

    // Unusually narrow anatomical regions may have no match in a depth band.
    // Still stay inside the SDF; never fall back to the exterior shell.
    if (!best) {
      for (let attempt = 0; attempt < 800; attempt++) {
        const { point, depth } = candidate(random, side, 0);
        if (depth < 0.055) continue;
        best = point;
        break;
      }
    }
    if (!best) {
      // A deterministic interior anchor is preferable to a misplaced node.
      best = new THREE.Vector3(0, 0.22, side * 0.56);
    }

    results.set(node.id, best);
    placed.push(best);
    if (side < 0) negative++;
    else positive++;
  });

  return new Map(ordered.map(node => [node.id, results.get(node.id)!]));
}
