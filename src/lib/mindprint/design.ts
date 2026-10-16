/** Canonical black/white stencil chart palette from the provided Aetheris
 * visual reference. Canvas painters need literal colors rather than CSS vars.
 * Different values are differentiated by monochrome luminance and labels.
 */
export const MINDPRINT_CHART_COLORS = [
  "#ffffff", "#e6e6e6", "#cccccc", "#b3b3b3",
  "#999999", "#808080", "#666666", "#4d4d4d",
] as const;
