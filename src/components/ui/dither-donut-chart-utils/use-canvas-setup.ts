import { useEffect, useRef, useState } from "react";
export function useCanvasSetup() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rect = useRef({ width: 0, height: 0 });
  const isVisible = useRef(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const measure = () => {
      const box = canvas.getBoundingClientRect();
      rect.current = { width: box.width, height: box.height };
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(box.width * dpr));
      canvas.height = Math.max(1, Math.round(box.height * dpr));
    };
    const resize = new ResizeObserver(measure);
    resize.observe(canvas);
    measure();
    const visible = typeof IntersectionObserver !== "undefined" ?
      new IntersectionObserver(([e]) => { isVisible.current = !!e?.isIntersecting; }) : null;
    visible?.observe(canvas);
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => { resize.disconnect(); visible?.disconnect(); mq.removeEventListener("change", sync); };
  }, []);
  return { canvasRef, rect, isVisible, reducedMotion };
}
