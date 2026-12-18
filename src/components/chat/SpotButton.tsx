"use client";

import { useState } from "react";
import { findSpots } from "@/lib/coach/spellingSpots";
import { useEditor } from "@/store/editorStore";

function formatTime(t: number): string {
  return Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");
}

export function SpotButton({ find }: { find: string[] }) {
  const project = useEditor((s) => s.project);
  const [turn, setTurn] = useState(0);

  const spots = project ? findSpots(project, find) : [];

  if (spots.length === 0) {
    return (
      <p data-spot-none className="mt-2 text-[13px] text-coach-mute">
        Not found in your titles or captions.
      </p>
    );
  }

  const spot = spots[turn % spots.length];
  const kindWord = spot.kind === "overlay" ? "Title" : "Caption";
  const time = formatTime(spot.start);

  return (
    <>
      <button
        type="button"
        data-spot-jump
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          const s = useEditor.getState();
          s.select({ kind: spot.kind, id: spot.id });
          s.setTool(spot.kind === "overlay" ? "text" : "subtitles");
          s.seek(Math.max(0, spot.start));
          setTurn(turn + 1);
        }}
        className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl bg-sys-blue px-4 py-3 text-[15px] font-medium text-white hover:bg-sys-blue/90"
      >
        {spots.length > 1
          ? `Take me to it · ${(turn % spots.length) + 1} of ${spots.length}`
          : "Take me to it"}
      </button>
      <p className="mt-1.5 text-[13px] text-coach-mute">
        {kindWord} at {time}: &quot;{spot.text}&quot;
      </p>
    </>
  );
}

