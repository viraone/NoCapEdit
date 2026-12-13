"use client";

import { useEffect, useRef } from "react";
import { getPreviewCanvas } from "@/components/CanvasRenderer";

export function MediaMirror({ width, height, className }: { width: number; height: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext("2d")!;
    let raf = 0;
    const loop = () => {
      const src = getPreviewCanvas();
      if (src && src.width && src.height) {
        const target = canvas.width / canvas.height;
        const source = src.width / src.height;
        let sx = 0;
        let sy = 0;
        let sw = src.width;
        let sh = src.height;
        if (source > target) {
          sw = src.height * target;
          sx = (src.width - sw) / 2;
        } else {
          sh = src.width / target;
          sy = (src.height - sh) / 2;
        }
        ctx.drawImage(src, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [width, height]);
  return <canvas ref={ref} className={className} style={{ width, height }} />;
}
