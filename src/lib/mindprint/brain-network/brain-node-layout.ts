/** Deterministic screen-plane spacing for an illustrative Brain visualization. */
export type BrainPosition = { id: string; x: number; y: number; z: number };
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
export function spreadBrainNodePositions<T extends BrainPosition>(input: T[], minSeparation = 0.28): T[] {
  const nodes = input.map(n => ({ ...n }));
  // The first node is the stable thinking core.
  for (let pass = 0; pass < 9; pass++) for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i], b = nodes[j];
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d >= minSeparation) continue;
      const angle = d < 1e-6 ? ((i * 17 + j * 31) % 360) * Math.PI / 180 : Math.atan2(dy, dx);
      const step = (minSeparation - d) * 0.53;
      const ux = Math.cos(angle) * step, uy = Math.sin(angle) * step;
      if (i !== 0) {
        a.x = clamp(a.x - ux, -1.95, 1.95);
        a.y = clamp(a.y - uy, -1.27, 1.25);
      }
      b.x = clamp(b.x + ux, -1.95, 1.95);
      b.y = clamp(b.y + uy, -1.27, 1.25);
    }
  }
  return nodes;
}
