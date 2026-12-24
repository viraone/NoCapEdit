"use client";

import { useDoneFlash } from "@/lib/chat/doneFlash";

export function ArrivedBadge() {
  const preview = useDoneFlash((s) => s.preview);
  const count = useDoneFlash((s) => s.count);

  if (preview === null) {
    return null;
  }

  return (
    <div
      role="status"
      data-arrived-badge
      className="pointer-events-none absolute inset-x-0 top-3 z-30 flex justify-center px-2"
    >
      <span
        key={count}
        className="rounded-full bg-[#4ade80] px-4 py-2 text-sm font-bold text-[#0c2416] shadow-[0_2px_14px_rgba(0,0,0,0.55)]"
      >
        {preview}
      </span>
    </div>
  );
}
