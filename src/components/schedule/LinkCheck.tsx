"use client";

import { useEffect, useState } from "react";
import type { ScheduleBridge } from "@/lib/schedule/scheduleBridge";

type CheckState = "ok" | "broken" | "unknown";

export function LinkCheck({ api, url }: { api: Pick<ScheduleBridge, "checkLink">; url: string }) {
  const [answer, setAnswer] = useState<{ url: string; state: CheckState; note: string } | null>(null);

  useEffect(() => {
    if (!url.trim()) return;
    let alive = true;
    api.checkLink(url).then(
      (res) => { if (alive) setAnswer({ url, state: res.state, note: res.note }); },
      () => { if (alive) setAnswer({ url, state: "unknown", note: "The link could not be checked." }); },
    );
    return () => { alive = false; };
  }, [api, url]);

  if (!url.trim()) return null;
  const shown = answer && answer.url === url ? answer : null;
  const state = shown ? shown.state : "checking";
  const note = shown ? shown.note : "Checking the link…";

  const cls =
    state === "ok"
      ? "text-sys-green"
      : state === "broken"
        ? "font-semibold text-sys-orange"
        : state === "unknown"
          ? "text-sys-orange/70"
          : "text-white/50";

  return (
    <p data-link-check={state} className={`text-[11.5px] ${cls}`}>
      {note}
      {state === "broken" ? " You can still schedule it." : ""}
    </p>
  );
}
