"use client";

import { Check, MoveHorizontal } from "lucide-react";
import type { ProductRow } from "@/components/chat/useProductFix";

export function ProductFrameRow({ row, number }: { row: ProductRow; number: number }) {
  if (row.state === "hidden") return null;
  return (
    <div className="mt-2" data-testid="coach-product-frame">
      <div className="flex items-center gap-2.5 rounded-[10px] bg-coach-raise px-2.5 py-2">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#1c2c4d] text-[#8fb8ff] text-[11px]">
          {number}
        </span>
        <span className="flex-1 text-[12px] text-white">
          {row.state === "done"
            ? "The product now fits inside the 9:16 frame."
            : row.text}
        </span>
        {row.state === "cut" ? (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={row.apply}
            className="flex items-center gap-1.5 rounded-lg border border-coach-edge bg-coach-bg px-2.5 py-1.5 text-[12px] text-white whitespace-nowrap"
          >
            <MoveHorizontal size={12} />
            Slide the picture
          </button>
        ) : (
          <span className="flex items-center gap-1 text-[12px] text-sys-green whitespace-nowrap">
            <Check size={12} />
            Done. Applied.
          </span>
        )}
      </div>
    </div>
  );
}

