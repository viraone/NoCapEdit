"use client";

import { Play, Square, ChevronUp, ChevronDown, X } from "lucide-react";
import React from "react";

export function MomentRow(p: {
  name: string;
  detail: string;
  playing: boolean;
  open: boolean;
  first: boolean;
  last: boolean;
  onPlay(): void;
  onToggle(): void;
  onUp(): void;
  onDown(): void;
  onRemove(): void;
  onDragStart(): void;
  onDrop(): void;
  children?: React.ReactNode;
}) {
  return (
    <div
      data-reel-moment
      draggable={!p.open}
      onDragStart={p.onDragStart}
      onDragOver={(e) => e.preventDefault()}
      onDrop={p.onDrop}
      className="border-b border-white/10 py-2"
    >
      <div className="flex items-center gap-2">
        <button
          type="button"
          data-reel-play
          aria-label={p.playing ? "Stop" : "Play"}
          onClick={p.onPlay}
          className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[10px] bg-white/10 text-white"
        >
          {p.playing ? <Square size={16} /> : <Play size={16} />}
        </button>
        <button
          type="button"
          data-reel-name
          aria-expanded={p.open}
          onClick={p.onToggle}
          className="min-w-0 flex-1 text-left"
        >
          <span className="block truncate text-[15px] text-white">{p.name}</span>
          <span className="block truncate text-[13px] text-white/60">{p.detail}</span>
        </button>
        <button
          type="button"
          data-reel-up
          aria-label="Move earlier"
          disabled={p.first}
          onClick={p.onUp}
          className="flex h-[30px] w-[26px] shrink-0 items-center justify-center text-white/80 disabled:opacity-25"
        >
          <ChevronUp size={16} />
        </button>
        <button
          type="button"
          data-reel-down
          aria-label="Move later"
          disabled={p.last}
          onClick={p.onDown}
          className="flex h-[30px] w-[26px] shrink-0 items-center justify-center text-white/80 disabled:opacity-25"
        >
          <ChevronDown size={16} />
        </button>
        <button
          type="button"
          data-reel-remove
          aria-label="Remove"
          onClick={p.onRemove}
          className="flex h-[30px] w-[26px] shrink-0 items-center justify-center text-white/80 disabled:opacity-25"
        >
          <X size={16} />
        </button>
      </div>
      {p.children}
    </div>
  );
}
