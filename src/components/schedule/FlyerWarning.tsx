"use client";

import { useState } from "react";
import { type Flyer, showAt, lateTimes } from "@/lib/schedule/flyer";

export function FlyerWarning({ flyer, times }: { flyer: Flyer | null; times: number[] }) {
  const [now] = useState(() => Date.now());

  if (!flyer) return null;
  const show = showAt(flyer, now);
  if (show === null) return null;
  const late = lateTimes(times, show);
  if (late.length === 0) return null;

  const showDate = new Date(show);
  const showStr = flyer.time
    ? showDate.toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "numeric" })
    : showDate.toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric" });
  const lateStr = late
    .map((t) => new Date(t).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "numeric" }))
    .join("; ");

  return (
    <p className="rf-read-note rounded-2xl border border-sys-orange/40 bg-sys-orange/10 p-3" data-flyer-late>
      The flyer&apos;s show is {showStr}. This posts after it: {lateStr}. Check the day and time.
    </p>
  );
}
