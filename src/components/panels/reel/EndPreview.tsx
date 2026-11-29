"use client";
import { useEffect, useRef } from "react";
import { useRecap } from "@/lib/recap/recapStore";
import { endCardPicture } from "@/lib/recap/trailerExtras";
import { endCardOverlays } from "@/lib/recap/trailerDressing";
import { drawTextOverlay } from "@/lib/captions/renderer";
import { ensureFontsLoaded } from "@/lib/captions/fonts";

export function EndPreview() {
  const closing = useRecap((s) => s.closing);
  const polish = useRecap((s) => s.polish);
  const endPhoto = useRecap((s) => s.endPhoto);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let alive = true;

    const draw = async () => {
      await ensureFontsLoaded();
      if (!alive) return;
      try {
        const file = await endCardPicture(540, 960, endPhoto?.blob);
        const bitmap = await createImageBitmap(file);
        if (!alive) return;
        ctx.drawImage(bitmap, 0, 0, 540, 960);
      } catch {
        ctx.fillStyle = "#111";
        ctx.fillRect(0, 0, 540, 960);
      }
      if (!alive) return;
      const overlays = endCardOverlays(0, 2.5, closing, polish.endDetails, polish.endStyle);
      for (const ov of overlays) {
        if (!alive) return;
        drawTextOverlay(ctx, ov, { width: 540, height: 960 }, 1);
      }
    };

    void draw();

    return () => {
      alive = false;
    };
  }, [closing, polish.endDetails, polish.endStyle, endPhoto]);

  return (
    <canvas
      ref={canvasRef}
      width={540}
      height={960}
      className="mx-auto block w-[160px] rounded-[12px] border border-white/25"
      data-recap-end-preview
      aria-label="Preview of the end card"
    />
  );
}
