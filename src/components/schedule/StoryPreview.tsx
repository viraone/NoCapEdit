"use client";

import { useRef, useState } from "react";
import { previewSpots } from "@/lib/schedule/storyPreview";

export function StoryPreview({
  thumb,
  name,
  linkUrl,
  linkLabel,
  linkAt,
  overlay,
  overlayAt,
  linkPos,
  onLinkMove,
}: {
  thumb: string;
  name: string;
  linkUrl: string;
  linkLabel: string;
  linkAt: "top" | "middle" | "bottom";
  overlay: string;
  overlayAt: "top" | "middle" | "bottom";
  linkPos?: { x: number; y: number } | null;
  onLinkMove?: (pos: { x: number; y: number } | null) => void;
}) {
  const spots = previewSpots({ linkUrl, linkLabel, linkAt, overlay, overlayAt, linkPos });
  const hasContent = spots.length > 0;
  const hasLinkSpot = spots.some((s) => s.kind === "link");
  const previewRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ pointerId: number; offsetX: number; offsetY: number; startX: number; startY: number; moved: boolean } | null>(null);
  const [dragging, setDragging] = useState(false);

  const clamp = (x: number, y: number, stickerW: number, boxW: number) => {
    const halfW = stickerW / 2 / boxW;
    const minX = Math.max(0.15, halfW);
    const maxX = Math.min(0.85, 1 - halfW);
    const cx = minX > maxX ? 0.5 : Math.min(maxX, Math.max(minX, x));
    const cy = Math.min(0.86, Math.max(0.12, y));
    return { x: cx, y: cy };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!onLinkMove) return;
    const target = e.currentTarget;
    const preview = previewRef.current;
    if (!preview) return;
    const targetRect = target.getBoundingClientRect();
    const offsetX = e.clientX - (targetRect.left + targetRect.width / 2);
    const offsetY = e.clientY - (targetRect.top + targetRect.height / 2);
    target.setPointerCapture(e.pointerId);
    dragRef.current = { pointerId: e.pointerId, offsetX, offsetY, startX: e.clientX, startY: e.clientY, moved: false };
    setDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!onLinkMove || !dragRef.current || dragRef.current.pointerId !== e.pointerId) return;
    const preview = previewRef.current;
    if (!preview) return;
    const previewRect = preview.getBoundingClientRect();
    const target = e.currentTarget;
    const targetRect = target.getBoundingClientRect();
    const newCenterX = e.clientX - dragRef.current.offsetX;
    const newCenterY = e.clientY - dragRef.current.offsetY;
    const rawX = (newCenterX - previewRect.left) / previewRect.width;
    const rawY = (newCenterY - previewRect.top) / previewRect.height;
    // A click that wobbles a pixel or two is not a drag.
    if (Math.hypot(e.clientX - dragRef.current.startX, e.clientY - dragRef.current.startY) > 3) dragRef.current.moved = true;
    if (dragRef.current.moved) onLinkMove(clamp(rawX, rawY, targetRect.width, previewRect.width));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current || dragRef.current.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setDragging(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    // From wherever it shows now, dragged or not.
    const from = spots.find((s) => s.kind === "link");
    if (!onLinkMove || !from) return;
    const preview = previewRef.current;
    if (!preview) return;
    const previewRect = preview.getBoundingClientRect();
    const target = e.currentTarget;
    const targetRect = target.getBoundingClientRect();
    let dx = 0;
    let dy = 0;
    if (e.key === "ArrowLeft") dx = -0.02;
    else if (e.key === "ArrowRight") dx = 0.02;
    else if (e.key === "ArrowUp") dy = -0.02;
    else if (e.key === "ArrowDown") dy = 0.02;
    else return;
    e.preventDefault();
    const clamped = clamp(from.x + dx, from.y + dy, targetRect.width, previewRect.width);
    onLinkMove(clamped);
  };

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-3">
      <p className="text-[13px] font-semibold text-white">Preview</p>
      <div className="mt-2 flex justify-center">
        <div
          ref={previewRef}
          data-story-preview
          role={onLinkMove ? "group" : "img"}
          aria-label={`Preview of ${name}`}
          className="relative overflow-hidden rounded-xl bg-black"
          style={{
            width: 200,
            aspectRatio: "9 / 16",
            backgroundImage: thumb ? `url(${thumb})` : undefined,
            backgroundSize: "contain",
            backgroundPosition: "center",
            backgroundRepeat: "no-repeat",
          }}
        >
          {spots.map((spot, i) => {
            const isLink = spot.kind === "link";
            const textLength = spot.text.length;
            
            // Calculate dynamic font size for link stickers
            // Base size 11px, shrinks as text gets longer
            let linkFontSize = 11;
            if (isLink) {
              if (textLength > 40) linkFontSize = 7;
              else if (textLength > 30) linkFontSize = 8;
              else if (textLength > 20) linkFontSize = 9;
              else if (textLength > 15) linkFontSize = 10;
            }

            const draggable = isLink && !!onLinkMove;

            return (
              <div
                key={i}
                className="absolute -translate-x-1/2 -translate-y-1/2"
                style={{
                  left: `${spot.x * 100}%`,
                  top: `${spot.y * 100}%`,
                  width: "max-content",
                  maxWidth: "90%",
                  cursor: draggable ? (dragging ? "grabbing" : "grab") : undefined,
                  touchAction: draggable ? "none" : undefined,
                }}
                tabIndex={draggable ? 0 : undefined}
                aria-label={draggable ? "Link sticker, drag or use the arrow keys to move it" : undefined}
                onPointerDown={draggable ? handlePointerDown : undefined}
                onPointerMove={draggable ? handlePointerMove : undefined}
                onPointerUp={draggable ? handlePointerUp : undefined}
                onPointerCancel={draggable ? handlePointerUp : undefined}
                onKeyDown={draggable ? handleKeyDown : undefined}
              >
                {isLink ? (
                  <span
                    data-preview-link
                    className="inline-block rounded-full bg-white px-3 py-1 font-semibold text-blue-600"
                    style={{
                      fontSize: `${linkFontSize}px`,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      maxWidth: "100%",
                      display: "block",
                    }}
                  >
                    {spot.text}
                  </span>
                ) : (
                  <span
                    data-preview-text
                    className="block text-center text-[13px] font-bold text-white"
                    style={{ textShadow: "0 1px 3px rgba(0,0,0,0.8)" }}
                  >
                    {spot.text}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
      {!hasContent && (
        <p className="mt-2 text-center text-[11px] text-white/40">
          No link sticker or text yet.
        </p>
      )}
      {onLinkMove && hasLinkSpot && (
        <div className="mt-2 text-center text-[11px] text-white/40">
          <p>Drag the sticker to move it.</p>
          {linkPos && (
            <button
              type="button"
              data-preview-reset
              onClick={() => onLinkMove(null)}
              className="mt-1 text-white/40 hover:text-white/60 underline"
            >
              Put it back
            </button>
          )}
        </div>
      )}
      <p className="mt-2 text-center text-[11px] text-white/40">
        An estimate: Instagram draws its own stickers, so size and place can differ a little. Rehearse is the real
        check.
      </p>
    </div>
  );
}
