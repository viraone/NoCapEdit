"use client";

import { Music2, Bot } from "lucide-react";
import type { CSSProperties } from "react";
import type { CoachKind } from "@/lib/coach/audience";

type Side = {
  side: CoachKind;
  name: string;
  full: string;
  hint: string;
  icon: typeof Music2;
};

const SIDES: Side[] = [
  { side: "tiktok", name: "TikTok", full: "TikTok coach", hint: "TikTok coach: for TikTok videos", icon: Music2 },
  { side: "instagram", name: "Bot", full: "Bot coach", hint: "Bot coach: for Instagram Reels", icon: Bot },
];

const WEBSITE_SIDES: Side[] = [
  { side: "instagram", name: "Instagram", full: "Instagram coach", hint: "Instagram coach: for Instagram Reels", icon: Bot },
];

const LIT_STYLE: Record<CoachKind, CSSProperties> = {
  tiktok: { background: "linear-gradient(135deg,#06b6d4,#ec4899)", boxShadow: "0 0 14px rgba(236,72,153,0.45)" },
  instagram: { background: "linear-gradient(135deg,#f59e0b,#d946ef)", boxShadow: "0 0 14px rgba(217,70,239,0.45)" },
};

export function CoachSwitch({ kind, open, busy, onPick }: {
  kind: CoachKind;
  open: boolean;
  busy?: boolean;
  onPick(kind: CoachKind): void;
}) {
  const onWebsite = typeof window !== "undefined" && !window.nocapDesktop;
  const sides = onWebsite ? WEBSITE_SIDES : SIDES;
  return (
    <div
      data-coach-switch
      data-coach-kind={kind}
      role="group"
      aria-label="Coach"
      className={`card flex h-[38px] shrink-0 items-center gap-0.5 p-[3px] ${open ? "ring-2 ring-sys-blue" : ""}`}
    >
      {sides.map(({ side, name, full, hint, icon: Icon }) => {
        const lit = kind === side;
        return (
          <button
            key={side}
            type="button"
            data-coach-side={side}
            data-reel-chat-open={lit ? "" : undefined}
            aria-pressed={lit}
            aria-label={full}
            title={!lit && busy ? "Wait for the report to finish" : hint}
            disabled={!lit && !!busy}
            onClick={() => onPick(side)}
            className={`flex h-full items-center gap-1.5 rounded-[9px] px-3 text-[13px] whitespace-nowrap transition disabled:opacity-40 ${lit ? "font-semibold text-white" : "text-label-2 hover:text-white"}`}
            style={lit ? LIT_STYLE[side] : undefined}
          >
            <Icon size={15} />
            <span>
              {name}
              <span className="hidden 2xl:inline"> coach</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
