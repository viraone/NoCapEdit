"use client";

import { useEditor } from "@/store/editorStore";
import { useCover } from "@/lib/coach/coverStore";
import { coachPrint } from "@/lib/coach/banner";
import { readySummary } from "@/lib/coach/readyCheck";
import { TikTokReminders } from "./TikTokReminders";
import { useReadyItems } from "@/components/chat/useReadyItems";

export function ReadyCheck() {
  const project = useEditor((s) => s.project);

  const coverProjectId = useCover((s) => s.projectId);
  const coverStatus = useCover((s) => s.status);
  const coverPrint = useCover((s) => s.print);
  const coverWatermarks = useCover((s) => s.watermarks);
  const coverAiNote = useCover((s) => s.aiNote);

  const items = useReadyItems();

  if (!project) return null;
  if (!items) return null;

  const summary = readySummary(items);

  const watermarksChecked =
    coverProjectId === project.id &&
    coverStatus === "done" &&
    coverPrint === coachPrint(project) &&
    coverWatermarks !== null;

  const isCoverBusy =
    coverProjectId === project.id &&
    (coverStatus === "grabbing" || coverStatus === "asking");

  const showNote =
    coverProjectId === project.id &&
    coverStatus === "done" &&
    coverPrint === coachPrint(project) &&
    coverAiNote !== null;

  const handleRunCover = () => {
    useCover.getState().run();
  };

  return (
    <div data-ready-check className="mt-3 rounded-xl border border-sys-gray4 bg-sys-gray5 p-4">
      <p data-ready-summary className="text-[16px] font-medium text-white">
        {summary}
      </p>

      <div className="mt-2 space-y-2">
        {items.map((item) => (
          <div
            key={item.id}
            data-ready-item={item.id}
            data-ready-level={item.level}
            className="flex items-start gap-3 py-2.5 border-b border-coach-line"
          >
            <span className="mt-0.5 shrink-0 text-[16px] leading-none">
              {item.level === "ok" && <span className="text-sys-green">✓</span>}
              {item.level === "look" && <span className="text-sys-amber">●</span>}
              {item.level === "warn" && <span className="text-sys-red">!</span>}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-medium text-white">{item.label}</p>
              <p className="text-[14px] leading-snug text-label-3">{item.text}</p>
            </div>
          </div>
        ))}
      </div>

      {!watermarksChecked && (
        <div className="mt-3">
          <button
            type="button"
            data-ready-watermarks
            onClick={handleRunCover}
            disabled={isCoverBusy}
            className="rounded-lg bg-sys-blue px-4 py-2.5 text-[14px] font-medium text-white hover:bg-sys-blue/90 disabled:opacity-50"
          >
            {isCoverBusy ? "Looking..." : "Look for watermarks"}
          </button>
        </div>
      )}

      {showNote && (
        <p data-ready-note className="mt-2 text-[13px] text-label-3">
          {coverAiNote} Watermarks were not checked.
        </p>
      )}

      <TikTokReminders defaultOpen />
    </div>
  );
}
