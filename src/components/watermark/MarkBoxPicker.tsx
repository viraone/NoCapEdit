"use client";

import { useRef } from "react";
import type { FracBox } from "@/lib/watermark/applyMark";
import { boxFromDrag, type Point } from "@/lib/watermark/dragBox";

export function MarkBoxPicker({
  frame,
  box,
  onBox,
  disabled,
}: {
  frame: string;
  box: FracBox | null;
  onBox: (box: FracBox | null) => void;
  disabled?: boolean;
}) {
  const startRef = useRef<Point | null>(null);

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (disabled || e.button !== 0) {
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    startRef.current = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const start = startRef.current;
    if (!start) {
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const here = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
    onBox(boxFromDrag(start, here, rect.width, rect.height));
  }

  function onPointerUp() {
    startRef.current = null;
  }

  return (
    <div
      className="relative select-none overflow-hidden rounded-[10px] touch-none cursor-crosshair"
      data-mark-picker
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={frame} alt="A frame from your video" draggable={false} className="block w-full" />
      {box ? (
        <div
          data-mark-box
          className="pointer-events-none absolute border-2 border-sys-blue bg-sys-blue/20"
          style={{
            left: `${box.x * 100}%`,
            top: `${box.y * 100}%`,
            width: `${box.w * 100}%`,
            height: `${box.h * 100}%`,
          }}
        />
      ) : null}
    </div>
  );
}
