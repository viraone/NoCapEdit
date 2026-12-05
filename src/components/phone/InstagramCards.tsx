"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { CalendarClock, Send, Share } from "lucide-react";
import { calmPrimary, calmSecondary } from "@/components/ui/Calm";

export type CardButton = ButtonHTMLAttributes<HTMLButtonElement> & { [key: `data-${string}`]: string | boolean | undefined };

/** Compact box showing which video is used, with a "Change" button to pick another file. */
export function VideoRow({ icon, title, text, busy, onChange, onBack, children }: { icon: ReactNode; title: string; text: string; busy: boolean; onChange: () => void; onBack?: () => void; children?: ReactNode }) {
  return (
    <div className="rounded-[12px] border border-white/20 bg-white/[0.04] px-3 py-2.5" data-instagram-video>
      <div className="flex items-center gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center text-white">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold text-white" title={title}>{title}</span>
          <span className="rf-read-face block text-[13px] text-white/60">{text}</span>
        </span>
        <button
          type="button"
          className="shrink-0 text-[13px] text-white underline focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70 disabled:opacity-40"
          data-instagram-pick
          title="Use another video file"
          disabled={busy}
          onClick={onChange}
        >
          Change
        </button>
      </div>
      {children}
      {onBack && (
        <button
          type="button"
          className="mt-2 text-[13px] text-white underline focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70 disabled:opacity-40"
          data-instagram-unpick
          disabled={busy}
          onClick={onBack}
        >
          Back to the export
        </button>
      )}
    </div>
  );
}

/** A card with a title, a line of text, and "Post now" / "Schedule" buttons. */
export function PostCard({ icon, title, text, now, schedule, note }: { icon: ReactNode; title: string; text: string; now: CardButton; schedule?: CardButton; note?: string }) {
  return (
    <div className="flex flex-col gap-3 rounded-[12px] border border-white/20 bg-white/[0.04] p-3">
      <div className="flex items-center gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center text-white">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold text-white">{title}</span>
          <span className="rf-read-face block text-[13px] text-white/60">{text}</span>
        </span>
      </div>
      <div className="flex gap-2">
        <button type="button" className={`${calmPrimary} flex-1 min-w-0 focus-visible:ring-2 focus-visible:ring-white/70`} {...now}>
          Post now
        </button>
        {schedule && (
          <button type="button" className={`${calmSecondary} flex-1 min-w-0 h-[44px] focus-visible:ring-2 focus-visible:ring-white/70`} {...schedule}>
            <CalendarClock size={15} /> Schedule
          </button>
        )}
      </div>
      {note && schedule && (
        <p className="rf-read-face text-[12px] text-white/50">{note}</p>
      )}
    </div>
  );
}

/** Two quiet text buttons at the bottom of the panel. */
export function FooterLinks({ send, exportAgain }: { send: CardButton; exportAgain: CardButton }) {
  return (
    <div className="flex flex-wrap items-center justify-between border-t border-white/15 pt-3">
      <button
        type="button"
        className="flex items-center gap-1.5 text-[13px] text-white/80 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70 disabled:opacity-40"
        {...send}
      >
        <Send size={14} /> Send to phone
      </button>
      <button
        type="button"
        className="flex items-center gap-1.5 text-[13px] text-white/80 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70 disabled:opacity-40"
        {...exportAgain}
      >
        <Share size={14} /> Export again
      </button>
    </div>
  );
}
