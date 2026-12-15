import { memo, useMemo } from "react";
import {
  projectPoint,
  type Camera,
} from "@/lib/mindprint/spatial-investigation";

/** A coordinate reference for the view. Decorative graticules never encode evidence. */
export const SpatialCore = memo(function SpatialCore({
  camera,
  width,
  height,
  count,
  id,
}: {
  camera: Camera;
  width: number;
  height: number;
  count: number;
  id: string;
}) {
  const r = Math.min(width, height) * 0.087 * camera.zoom;
  const curves = useMemo(() => {
    const path = (lat: number, meridian: boolean) =>
      Array.from({ length: 49 }, (_, i) => {
        const a = (i * Math.PI) / 24,
          b = meridian ? a : lat,
          theta = meridian ? lat : a;
        const p = projectPoint(
          {
            x: 0.29 * Math.cos(b) * Math.cos(theta),
            y: 0.29 * Math.sin(b),
            z: 0.29 * Math.cos(b) * Math.sin(theta),
          },
          camera,
          width,
          height,
        );
        return (i ? "L" : "M") + p.x.toFixed(1) + " " + p.y.toFixed(1);
      }).join("");
    return Array.from({ length: 17 }, (_, i) =>
      path(i < 9 ? (i - 4) * 0.29 : ((i - 9) * Math.PI) / 8, i >= 9),
    );
  }, [camera, width, height]);
  const x = width / 2,
    y = height / 2;
  return (
    <g pointerEvents="none" aria-hidden="true">
      <defs>
        <linearGradient id={id + "grid"} x1="0" x2="1" y1="0" y2=".6">
          <stop stopColor="#ffd394" />
          <stop offset=".34" stopColor="#ff8a45" />
          <stop offset=".65" stopColor="#91dfff" />
          <stop offset="1" stopColor="#5c8aff" />
        </linearGradient>
        <radialGradient id={id + "halo"}>
          <stop stopColor="#4b88ab" stopOpacity=".52" />
          <stop offset=".62" stopColor="#2e65b4" stopOpacity=".13" />
          <stop offset="1" stopColor="#183c6f" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx={x} cy={y} r={r * 2.5} fill={"url(#" + id + "halo)"} />
      <g stroke={"url(#" + id + "grid)"} fill="none">
        {curves.map((d, i) => (
          <path key={i} d={d} strokeWidth=".75" opacity=".59" />
        ))}
        <circle cx={x} cy={y} r={r * 1.04} strokeWidth="1.6" />
        <circle cx={x} cy={y} r={r * 1.22} strokeDasharray="1 4" opacity=".7" />
        <circle
          cx={x}
          cy={y}
          r={r * 1.36}
          strokeDasharray={r * 0.36 + " " + r * 0.71}
          className="mp-spin"
          opacity=".68"
        />
      </g>
      <circle cx={x} cy={y} r={r * 0.72} fill="#091421" opacity=".91" />
      <text
        x={x}
        y={y + 4}
        fill="#f3f9ff"
        textAnchor="middle"
        fontWeight="650"
        fontSize={Math.max(12, Math.min(24, r * 0.5))}
      >
        {count}
      </text>
      {r > 34 && (
        <text
          x={x}
          y={y + 17}
          fill="#b7d6ec"
          textAnchor="middle"
          fontSize="8"
          letterSpacing="1"
        >
          RECORDS
        </text>
      )}
    </g>
  );
});
