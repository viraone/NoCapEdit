"use client";

import { useState } from "react";
import { usePosted, postedLabel } from "@/lib/coach/posted";

export function OnThePhone({ projectId }: { projectId: string }) {
  const at = usePosted((s) => s.posted[projectId]);
  const [now] = useState(() => Date.now());

  if (at === undefined) {
    return (
      <div data-on-the-phone className="rounded-xl border border-coach-line p-4 space-y-2">
        <div className="text-[15px] font-medium text-white">Then, on the phone</div>
        <ol className="text-[14px] text-white/80 list-decimal pl-5 space-y-1">
          <li>Choose the cover picture.</li>
          <li>Turn on Disclose commercial content and pick Your brand.</li>
          <li>Read the caption once more, then tap Post.</li>
        </ol>
        <div className="text-[13px] text-coach-mute">
          The app never taps Post. When your video is up, tell it here.
        </div>
        <button
          type="button"
          data-posted-mark
          className="rounded-lg bg-white px-3.5 py-2 text-[14px] font-medium text-black"
          onClick={() => usePosted.getState().mark(projectId, Date.now())}
        >
          I posted it
        </button>
      </div>
    );
  }

  return (
    <div data-on-the-phone data-posted className="rounded-xl border border-sys-green/40 bg-sys-green/10 p-4 space-y-2">
      <div className="text-[15px] font-medium text-sys-green">
        {"✓ "}
        {postedLabel(at, now)}
      </div>
      <div className="text-[14px] text-white/80">
        Come back in a day or two, open Learn at the top and type in TikTok&apos;s numbers. The coach will tell you what to change next time.
      </div>
      <button
        type="button"
        data-posted-undo
        className="text-[12px] text-coach-mute underline hover:text-white"
        onClick={() => usePosted.getState().unmark(projectId)}
      >
        Not posted after all
      </button>
    </div>
  );
}
