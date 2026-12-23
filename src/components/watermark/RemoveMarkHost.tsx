"use client";

import { useEffect } from "react";
import { RemoveMarkDialog } from "@/components/watermark/RemoveMarkDialog";
import { useMarkAsk } from "@/lib/watermark/markAsk";
import { useEditor } from "@/store/editorStore";

/** Shows the Remove watermark window when another part of the app (the chat) asks for it. */
export function RemoveMarkHost() {
  const ask = useMarkAsk((s) => s.ask);
  const close = useMarkAsk((s) => s.close);
  const clip = useEditor((s) =>
    ask ? s.project?.clips.find((c) => c.id === ask.clipId) ?? null : null
  );

  // The clip is gone (removed, or another project opened): forget the request, so it cannot open later by itself.
  useEffect(() => {
    if (ask && !clip) {
      close();
    }
  }, [ask, clip, close]);

  if (!ask || !clip) {
    return null;
  }

  return (
    <RemoveMarkDialog key={ask.clipId} clip={clip} startBox={ask.box} onClose={close} />
  );
}
