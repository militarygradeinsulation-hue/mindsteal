/**
 * Convert an ordinary mouse wheel or trackpad delta into a bounded orbital
 * camera distance. Pure math keeps the WebGL scene testable without a canvas.
 */
export function brainWheelDistance(distance: number, deltaY: number, deltaMode: number, min = 2.4, max = 12): number {
  const units = deltaMode === 1 ? 16 : deltaMode === 2 ? 600 : 1;
  const delta = Math.max(-120, Math.min(120, deltaY * units));
  return Math.max(min, Math.min(max, distance * Math.exp(delta * 0.002)));
}
