"use client";

import { useRef, useState } from "react";
import type { ReelItem } from "@/lib/coach/reelOrder";
import { moveKey, reelSeconds } from "@/lib/coach/reelOrder";
import { partsOf } from "@/lib/coach/spanParts";

export function ReelOrderList({ items, min, max, onOrder, onRemove }: { items: ReelItem[]; min: number; max: number; onOrder: (keys: string[]) => void; onRemove: (key: string) => void }) {
  const total = Math.round(reelSeconds(items));
  const outOfRange = total < min || total > max;

  const [localItems, setLocalItems] = useState<ReelItem[]>(items);
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [grabbing, setGrabbing] = useState(false);
  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const dragStartKeys = useRef<string[]>([]);

  const currentItems = dragKey !== null ? localItems : items;
  const currentKeys = currentItems.map((i) => i.key);

  const setRowRef = (key: string) => (el: HTMLDivElement | null) => {
    if (el) rowRefs.current.set(key, el);
    else rowRefs.current.delete(key);
  };

  const listRef = useRef<HTMLDivElement>(null);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>, key: string) => {
    if ((e.target as HTMLElement).closest("button")) return;
    e.preventDefault();
    listRef.current?.setPointerCapture(e.pointerId);
    setDragKey(key);
    setGrabbing(true);
    setLocalItems(items);
    dragStartKeys.current = items.map((i) => i.key);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragKey === null) return;
    const y = e.clientY;
    let targetIndex = -1;
    let minDist = Infinity;
    currentItems.forEach((item, idx) => {
      const el = rowRefs.current.get(item.key);
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const mid = rect.top + rect.height / 2;
      const dist = Math.abs(y - mid);
      if (dist < minDist) {
        minDist = dist;
        targetIndex = idx;
      }
    });
    if (targetIndex === -1) return;
    const from = currentKeys.indexOf(dragKey);
    if (from === -1 || from === targetIndex) return;
    const nextKeys = moveKey(currentKeys, from, targetIndex);
    const byKey = new Map(items.map((i) => [i.key, i]));
    const nextItems = nextKeys.map((k) => byKey.get(k)).filter((i): i is ReelItem => !!i);
    setLocalItems(nextItems);
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragKey === null) return;
    listRef.current?.releasePointerCapture(e.pointerId);
    const finalKeys = currentKeys;
    const changed = finalKeys.join(",") !== dragStartKeys.current.join(",");
    setDragKey(null);
    setGrabbing(false);
    if (changed) onOrder(finalKeys);
  };

  const onPointerCancel = () => {
    setDragKey(null);
    setGrabbing(false);
  };

  const onLostPointerCapture = () => {
    setDragKey(null);
    setGrabbing(false);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>, key: string) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    const keys = currentKeys;
    const from = keys.indexOf(key);
    if (from === -1) return;
    const to = e.key === "ArrowUp" ? from - 1 : from + 1;
    if (to < 0 || to >= keys.length) return;
    const nextKeys = moveKey(keys, from, to);
    onOrder(nextKeys);
  };

  return (
    <div
      ref={listRef}
      data-testid="coach-reel-list"
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onLostPointerCapture={onLostPointerCapture}
      className="rounded-[10px] bg-black/25 p-2.5 flex flex-col gap-1.5"
    >
      <div className="flex items-baseline justify-between gap-2">
        <div className="text-[15px] font-medium">
          Your reel · <span className={outOfRange ? "text-amber-300" : ""}>{total} s</span>
        </div>
        <div className="text-[13px] text-coach-mute">goal {min} to {max} s</div>
      </div>
      <div className="text-[13px] text-coach-mute">Press and hold a clip to move it</div>
      {currentItems.map((item) => {
        const seconds = Math.round(partsOf(item).reduce((s, p) => s + (p.end - p.start), 0));
        const isDragging = dragKey === item.key;
        return (
          <div
            key={item.key}
            ref={setRowRef(item.key)}
            data-testid="coach-reel-row"
            data-key={item.key}
            tabIndex={0}
            onPointerDown={(e) => onPointerDown(e, item.key)}
            onKeyDown={(e) => onKeyDown(e, item.key)}
            className={`flex items-center gap-2 py-1 text-[13px] select-none touch-none ${isDragging ? "bg-white/10" : ""} ${grabbing && isDragging ? "cursor-grabbing" : "cursor-grab"}`}
          >
            <span className="text-coach-mute">≡</span>
            <div className="flex-1 min-w-0">
              <div className="truncate">{item.name}</div>
              <div className="truncate text-[13px] text-coach-mute">{item.words}</div>
            </div>
            <div className="text-[13px] text-coach-mute whitespace-nowrap">{seconds} s</div>
            {item.added && (
              <button
                type="button"
                aria-label="Take out of the reel"
                onClick={() => onRemove(item.key.replace(/^a/, ""))}
                className="p-2.5 text-[13px] text-coach-mute hover:text-white"
              >
                ✕
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
