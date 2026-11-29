"use client";
import { cx } from "@/lib/utils/cx";
import { ChevronDown } from "lucide-react";
import { useState, type ReactNode } from "react";
import { PanelSection } from "@/components/ui/Panel";

export const calmPrimary = "flex h-[44px] w-full items-center justify-center gap-2 rounded-[10px] bg-white text-[15px] font-semibold text-black disabled:opacity-40";
export const calmSecondary = "flex min-h-[40px] items-center justify-center gap-2 rounded-[10px] border border-white/25 px-3 text-[14px] text-white disabled:opacity-40";

export function CalmPanel({ children, bar }: { children: ReactNode; bar?: ReactNode }) {
  return (
    <PanelSection className="rf-calm">
      <div>{children}</div>
      {bar ? <div data-calm-bar className="sticky bottom-0 z-10 max-h-[70vh] space-y-2 overflow-y-auto border-t border-white/15 bg-sys-gray6 pb-1 pt-2">{bar}</div> : null}
    </PanelSection>
  );
}

export function CalmGroup({ title, right, children }: { title?: ReactNode; right?: ReactNode; children: ReactNode }) {
  return (
    <div className="space-y-2.5 border-b border-white/10 py-3">
      {title || right ? <div className="flex items-center justify-between gap-2"><h3 className="min-w-0 text-[15px] font-semibold text-white">{title}</h3>{right}</div> : null}
      {children}
    </div>
  );
}

export function CalmRow({ id, title, summary, defaultOpen, open, onToggle, children }: { id: string; title: string; summary?: ReactNode; defaultOpen?: boolean; open?: boolean; onToggle?: (next: boolean) => void; children: ReactNode }) {
  const [own, setOwn] = useState(defaultOpen ?? false);
  const isOpen = open ?? own;

  return (
    <div className="border-b border-white/10">
      <button
        type="button"
        data-calm-row={id}
        aria-expanded={isOpen}
        onClick={() => {
          setOwn(!isOpen);
          onToggle?.(!isOpen);
        }}
        className="flex w-full items-center gap-3 py-2.5 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold text-white">{title}</span>
          {summary && <span className="block truncate text-[13px] text-white/60">{summary}</span>}
        </span>
        <ChevronDown size={16} className={cx("shrink-0 text-white/60 transition-transform", isOpen && "rotate-180")} />
      </button>
      <div className="space-y-2.5 pb-3 pt-1" hidden={!isOpen}>{children}</div>
    </div>
  );
}
