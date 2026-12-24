"use client";

import { useEffect, useRef } from "react";
import { useDoneFlash } from "@/lib/chat/doneFlash";

export function DoneFlashMark({ pxPerSec }: { pxPerSec: number }) {
  const at = useDoneFlash((s) => s.at);
  const label = useDoneFlash((s) => s.label);
  const count = useDoneFlash((s) => s.count);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (at !== null && ref.current) {
      ref.current.scrollIntoView({
        block: "nearest",
        inline: "center",
        behavior: "smooth",
      });
    }
  }, [count, at]);

  if (at === null) {
    return null;
  }

  return (
    <>
      <div
        ref={ref}
        data-done-flash
        className="pointer-events-none absolute top-0 h-full w-1 animate-pulse rounded bg-[#4ade80] shadow-[0_0_14px_4px_rgba(74,222,128,0.7)]"
        style={{ left: at * pxPerSec - 2 }}
      />
      <span
        data-done-flash-label
        className="pointer-events-none absolute -top-4 rounded bg-[#4ade80] px-1.5 text-[11px] font-semibold text-[#0c2416] whitespace-nowrap"
        style={{ left: Math.max(0, at * pxPerSec - 30) }}
      >
        {label}
      </span>
    </>
  );
}
