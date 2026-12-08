"use client";

import { useState, type ReactNode } from "react";
import { PlusCircle } from "lucide-react";

// Keeps the list's add buttons behind one button while something is waiting to post.
export function FoldedAdd({
  fold,
  children,
}: {
  fold: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);

  if (!fold || open) {
    return <>{children}</>;
  }

  return (
    <button
      type="button"
      data-schedule-more
      onClick={() => setOpen(true)}
      className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 py-2.5 text-sm font-semibold text-white/90 hover:bg-white/5"
    >
      <PlusCircle size={15} />
      Schedule something else
    </button>
  );
}
