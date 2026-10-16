/** The canonical MINDPRINT/Aetheris chart palette.
 * Keep aligned with --chart-1…--chart-8 in src/styles.css.
 * Canvas paint requires resolved hex colors rather than CSS var() strings.
 */
export const MINDPRINT_CHART_COLORS = [
  "#f4a125", "#e6b765", "#c78522", "#a8793b",
  "#e2ce9f", "#8e876f", "#bb9d70", "#8d99a6",
] as const;
