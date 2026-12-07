"use client";
import { useEffect } from "react";
import { startPreview, stopPreview, useChatPreview } from "@/lib/chat/previewDraft";
import type { PlannedChange } from "@/lib/chat/changeTypes";

export function PreviewButton({ changes }: { changes: PlannedChange[] }) {
  const storeChanges = useChatPreview((s) => s.changes);
  const previewing = storeChanges === changes;

  useEffect(() => () => {
    if (useChatPreview.getState().changes === changes) stopPreview();
  }, [changes]);

  if (changes.length === 0) return null;

  return (
    <button
      type="button"
      data-chat-preview
      onClick={() => {
        if (previewing) {
          stopPreview();
        } else {
          startPreview(changes);
        }
      }}
      className="rounded bg-sys-gray4 px-2 py-1 text-[12px] font-medium text-label-1 hover:bg-sys-gray4/80"
    >
      {previewing ? "Stop preview" : "Preview"}
    </button>
  );
}
