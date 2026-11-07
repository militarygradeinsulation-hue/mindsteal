/**
 * Shared spatial layout for Brain nodes. Used by the report Thinking Pattern
 * brain (from-thinking-graph) and the anonymous homepage illustration so both
 * place nodes with the exact same per-domain anchors and deterministic jitter.
 * Coordinates are illustrative, never neurological measurements.
 */
import type { ThinkingLayer } from "../thinking-graph";

export const BRAIN_LAYER_COORDINATES: Record<ThinkingLayer, [number, number, number]> = {
  thinking: [0.66, 0.82, 0.68],
  communication: [-1.45, 0.69, 0.60],
  decisions: [-0.53, 0.72, 0.70],
  trust: [-0.91, -0.25, 0.70],
  proof: [-1.10, 0.06, 0.65],
  leadership: [-0.32, 0.01, 1.12],
  risk: [1.01, -0.39, 0.76],
  drivers: [-1.35, 0.33, 0.61],
  friction: [0.88, -0.26, 0.77],
  hypotheses: [1.40, 0.38, 0.60],
  situations: [0.20, -0.87, 0.65],
};

/** Report brain caps: up to 8 nodes per evidence domain, 88 nodes total. */
export const BRAIN_NODES_PER_LAYER = 8;
export const BRAIN_MAX_NODES = 88;
export const BRAIN_CORE_POSITION = { x: -0.45, y: -0.03, z: 0.48 } as const;

export function brainLayoutHash(s: string) {
  let value = 2166136261;
  for (let i = 0; i < s.length; i++) {
    value ^= s.charCodeAt(i);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

function jitter(seed: number, offset: number) {
  const value = Math.imul(seed ^ (seed >>> (offset + 1)), 2654435761 + offset * 17);
  return ((value >>> 0) % 1000) / 1000 - 0.5;
}

export function placeBrainNode(id: string, layer: ThinkingLayer) {
  const base = BRAIN_LAYER_COORDINATES[layer] ?? BRAIN_LAYER_COORDINATES.thinking;
  const seed = brainLayoutHash(id);
  return {
    x: base[0] + jitter(seed, 3) * 0.66,
    y: base[1] + jitter(seed, 8) * 0.54,
    z: base[2] + jitter(seed, 12) * 0.38,
  };
}
