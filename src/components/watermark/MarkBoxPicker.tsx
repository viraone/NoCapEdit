"use client";

import { useRef } from "react";
import type { FracBox } from "@/lib/watermark/applyMark";
import { boxFromDrag, type Point } from "@/lib/watermark/dragBox";

export function MarkBoxPicker({
  frame,
  box,
  onBox,
  disabled,
  onCommit,
  safeZoneTop,
  fitViewport,
}: {
  frame: string;
  box: FracBox | null;
  onBox: (box: FracBox | null) => void;
  disabled?: boolean;
  onCommit?: (box: FracBox) => void;
  safeZoneTop?: number;
  fitViewport?: boolean;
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

  function onPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (startRef.current) {
      const rect = e.currentTarget.getBoundingClientRect();
      const here = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };
      const committed = boxFromDrag(startRef.current, here, rect.width, rect.height);
      startRef.current = null;
      if (committed) {
        onBox(committed);
        onCommit?.(committed);
      }
    } else {
      startRef.current = null;
    }
  }

  const picker = (
    <div
      className={`relative select-none overflow-hidden rounded-[10px] touch-none cursor-crosshair ${fitViewport ? "inline-block" : "block w-full"}`}
      data-mark-picker
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        startRef.current = null;
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={frame}
        alt="A frame from your video"
        draggable={false}
        className={fitViewport ? "block max-h-[44vh] w-auto max-w-full" : "block w-full"}
      />
      {typeof safeZoneTop === "number" && safeZoneTop > 0 ? (
        <div
          className="pointer-events-none absolute border border-dashed border-amber-300/70 bg-amber-300/10"
          style={{
            top: 0,
            left: 4,
            right: 4,
            height: `${safeZoneTop * 100}%`,
          }}
        >
          <span className="text-[11px] font-semibold text-amber-200 bg-black/70 px-1.5 py-0.5 rounded">
            Keep clear of TikTok search
          </span>
        </div>
      ) : null}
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

  if (fitViewport) {
    return <div className="flex justify-center">{picker}</div>;
  }

  return picker;
}
