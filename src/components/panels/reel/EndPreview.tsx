"use client";
import { useEffect, useRef, useState } from "react";
import { useRecap } from "@/lib/recap/recapStore";
import { endCardPicture } from "@/lib/recap/trailerExtras";
import { endCardOverlays } from "@/lib/recap/trailerDressing";
import { textOverlayRect, drawTextOverlay } from "@/lib/captions/renderer";
import { ensureFontsLoaded } from "@/lib/captions/fonts";
import { applyEndLayout, clampPlace, type EndLine, type LinePlace } from "@/lib/recap/endLayout";

export function EndPreview() {
  const closing = useRecap((s) => s.closing);
  const polish = useRecap((s) => s.polish);
  const setPolish = useRecap((s) => s.setPolish);
  const endPhoto = useRecap((s) => s.endPhoto);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [selected, setSelected] = useState<EndLine | null>(null);
  const dragRef = useRef<{ line: EndLine; px: number; py: number; start: LinePlace } | null>(null);

  const overlays = applyEndLayout(endCardOverlays(0, 2.5, closing, polish.endDetails, polish.endStyle), polish.endLayout);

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
      for (const ov of overlays) {
        if (!alive) return;
        drawTextOverlay(ctx, ov, { width: 540, height: 960 }, 1);
      }
      if (!alive || !selected) return;
      const idx = selected === "headline" ? 0 : 1;
      const ov = overlays[idx];
      if (!ov) return;
      const r = textOverlayRect(ctx, ov, { width: 540, height: 960 }, 1);
      ctx.save();
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 4;
      ctx.setLineDash([12, 8]);
      ctx.strokeRect(r.x, r.y, r.w, r.h);
      ctx.restore();
    };
    void draw();
    return () => { alive = false; };
  }, [closing, polish.endDetails, polish.endStyle, endPhoto, selected, overlays]);

  const toCanvas = (e: React.PointerEvent<HTMLCanvasElement> | React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return { x: (e.clientX - rect.left) * (540 / rect.width), y: (e.clientY - rect.top) * (960 / rect.height) };
  };

  const hitTest = (x: number, y: number): EndLine | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    for (let i = 0; i < overlays.length; i++) {
      const r = textOverlayRect(ctx, overlays[i], { width: 540, height: 960 }, 1);
      if (x >= r.x - 20 && x <= r.x + r.w + 20 && y >= r.y - 20 && y <= r.y + r.h + 20) {
        return i === 0 ? "headline" : "details";
      }
    }
    return null;
  };

  const placeOf = (line: EndLine): LinePlace => {
    const ov = overlays[line === "headline" ? 0 : 1];
    return { x: ov?.x ?? 0.5, y: ov?.y ?? 0.5, size: polish.endLayout[line]?.size ?? 1 };
  };

  const onDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { x, y } = toCanvas(e);
    setSelected(hitTest(x, y));
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!selected) return;
    const { x, y } = toCanvas(e);
    if (hitTest(x, y) !== selected) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { line: selected, px: x, py: y, start: placeOf(selected) };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const { x, y } = toCanvas(e);
    const place = clampPlace({ x: d.start.x + (x - d.px) / 540, y: d.start.y + (y - d.py) / 960, size: d.start.size });
    setPolish({ endLayout: { ...polish.endLayout, [d.line]: place } });
  };

  const stopDrag = () => { dragRef.current = null; };

  const onKeyDown = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    if (!selected) return;
    if (e.key === "Escape") { setSelected(null); return; }
    const dx = e.key === "ArrowLeft" ? -0.01 : e.key === "ArrowRight" ? 0.01 : 0;
    const dy = e.key === "ArrowUp" ? -0.01 : e.key === "ArrowDown" ? 0.01 : 0;
    if (dx === 0 && dy === 0) return;
    e.preventDefault();
    const cur = placeOf(selected);
    setPolish({ endLayout: { ...polish.endLayout, [selected]: clampPlace({ x: cur.x + dx, y: cur.y + dy, size: cur.size }) } });
  };

  const setSize = (delta: number) => {
    if (!selected) return;
    const cur = placeOf(selected);
    setPolish({ endLayout: { ...polish.endLayout, [selected]: clampPlace({ ...cur, size: cur.size + delta }) } });
  };

  const reset = () => {
    if (!selected) return;
    const next = { ...polish.endLayout };
    delete next[selected];
    setPolish({ endLayout: next });
  };

  return (
    <div>
      <div className="flex h-[70px] flex-col justify-center gap-1">
        {selected ? (
          <div data-recap-end-tools className="space-y-1">
            <p className="text-center text-[13px] text-white">Drag to move the {selected === "headline" ? "big line" : "date line"}.</p>
            <div className="grid grid-cols-4 gap-2">
              <button type="button" data-recap-end-smaller className="h-[36px] rounded-[8px] border border-white/25 text-[13px] text-white" onClick={() => setSize(-0.1)}>A−</button>
              <button type="button" data-recap-end-bigger className="h-[36px] rounded-[8px] border border-white/25 text-[13px] text-white" onClick={() => setSize(0.1)}>A+</button>
              <button type="button" data-recap-end-reset className="h-[36px] rounded-[8px] border border-white/25 text-[13px] text-white" onClick={reset}>Reset</button>
              <button type="button" data-recap-end-done className="h-[36px] rounded-[8px] border border-white/25 text-[13px] text-white" onClick={() => setSelected(null)}>Done</button>
            </div>
          </div>
        ) : (
          <p className="text-center text-[13px] text-white/60">Double-click a line to move it.</p>
        )}
      </div>
      <canvas
        ref={canvasRef}
        width={540}
        height={960}
        className="mx-auto block w-[220px] touch-none select-none rounded-[12px] border border-white/25"
        data-recap-end-preview
        tabIndex={0}
        aria-label="Preview of the end card"
        onDoubleClick={onDoubleClick}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={stopDrag}
        onPointerCancel={stopDrag}
        onKeyDown={onKeyDown}
      />
    </div>
  );
}
