"use client";

import { Image as ImageIcon } from "lucide-react";
import type { StorySlot } from "@/lib/phone/phoneBridge";
import type { ScheduleStatus } from "@/lib/schedule/scheduleBridge";
import { segment, segmentRow } from "@/components/phone/dialogParts";

export const clean = (e: unknown, fallback: string) => (e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, "") : fallback);

/** A scheduled Story is never posted with words missing, so these are refused rather than left out. */
export const CANNOT_TYPE = "Instagram's Text tool cannot type emoji or accents, so this cannot be scheduled with them. Take them out, or put them in the picture itself.";

/** A small picture of the picked file, drawn as a background so Next needs no image tag. */
export function Thumb({ src, name, size = "h-14 w-14" }: { src: string; name: string; size?: string }) {
  if (src) {
    return <span role="img" aria-label={name} className={`shrink-0 rounded-xl bg-cover bg-center ring-1 ring-white/10 ${size}`} style={{ backgroundImage: `url("${src}")` }} />;
  }
  return (
    <span aria-hidden className={`grid shrink-0 place-items-center rounded-xl bg-white/[0.06] text-white/40 ring-1 ring-inset ring-white/10 ${size}`}>
      <ImageIcon size={18} />
    </span>
  );
}

/** Where a sticker or a line of text goes on the Story: top, middle or bottom. */
export function SlotPicker({ value, onChange, name }: { value: StorySlot; onChange: (v: StorySlot) => void; name: string }) {
  return (
    <span className={segmentRow}>
      {(["top", "middle", "bottom"] as const).map((slot) => (
        <button
          key={slot}
          type="button"
          aria-pressed={value === slot}
          onClick={() => onChange(slot)}
          data-schedule-slot={`${name}-${slot}`}
          className={segment(value === slot)}
        >
          {slot === "top" ? "Top" : slot === "middle" ? "Middle" : "Bottom"}
        </button>
      ))}
    </span>
  );
}

export function statusPill(status: ScheduleStatus): string {
  switch (status) {
    case "shared":
      return "rounded-full bg-sys-green/15 px-2 py-0.5 text-[11px] font-semibold text-sys-green";
    case "needsYou":
      return "rounded-full bg-sys-orange/15 px-2 py-0.5 text-[11px] font-semibold text-sys-orange";
    case "missed":
      return "rounded-full bg-sys-red/15 px-2 py-0.5 text-[11px] font-semibold text-sys-red";
    case "posting":
    case "sharing":
      return "animate-pulse rounded-full bg-sys-blue/15 px-2 py-0.5 text-[11px] font-semibold text-sys-blue";
    default:
      return "rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-white/70";
  }
}

export const smallAction = "rf-read-face inline-flex h-7 items-center rounded-full border border-white/10 bg-white/[0.03] px-2.5 text-[11.5px] font-medium text-white/75 transition-colors enabled:hover:border-white/25 enabled:hover:text-white disabled:cursor-not-allowed disabled:opacity-45";
