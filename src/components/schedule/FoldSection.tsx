"use client";

import { useState, type ReactNode } from "react";

export function FoldSection({
  name,
  label,
  used,
  children,
}: {
  name: string;
  label: string;
  used: boolean;
  children: ReactNode;
}) {
  const [opened, setOpened] = useState(false);
  const open = used || opened;

  if (open) {
    return (
      <div onFocusCapture={() => setOpened(true)}>{children}</div>
    );
  }

  return (
    <button
      type="button"
      data-fold={name}
      onClick={() => setOpened(true)}
      className="w-full rounded-lg border border-white/10 px-3 py-1.5 text-[12px] text-white hover:bg-white/10"
    >
      + {label}
    </button>
  );
}
