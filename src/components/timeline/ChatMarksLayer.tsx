"use client";
import { useMemo } from "react";
import { useEditor } from "@/store/editorStore";
import { useReelChat } from "@/lib/chat/chatStore";
import { videoPrint } from "@/lib/chat/planChanges";
import { pendingChanges, timelineMarks } from "@/lib/chat/timelineMarks";
import { useSwipeRisks } from "@/components/chat/useSwipeRisks";
import { layoutClips } from "@/lib/models/timeline";
import { DoneFlashMark } from "@/components/timeline/DoneFlashMark";

export function ChatMarksLayer(props: { pxPerSec: number; duration: number; top: number; height: number }) {
  const { pxPerSec, top, height } = props;
  const open = useReelChat((s) => s.open);
  const project = useEditor((s) => s.project);
  const projectId = project?.id;
  const messages = useReelChat((s) => (projectId ? s.threads[projectId] : undefined));

  const print = useMemo(() => (project ? videoPrint(project) : ""), [project]);
  const marks = useMemo(() => timelineMarks(pendingChanges(messages, print)), [messages, print]);
  const risks = useSwipeRisks(project);
  const layouts = useMemo(() => (project ? layoutClips(project.clips) : []), [project]);

  if (!open || !project) return null;

  return (
    <div className="pointer-events-none absolute left-0 right-0 z-20" style={{ top, height }} data-chat-marks>
      <DoneFlashMark pxPerSec={pxPerSec} />
      {marks.cuts.map((range, i) => {
        const left = range.from * pxPerSec;
        const width = Math.max(2, (range.to - range.from) * pxPerSec);
        return (
          <div
            key={`cut-${i}`}
            data-chat-cut-band
            title={`Will be cut: ${(range.to - range.from).toFixed(1)} s`}
            className="pointer-events-none absolute top-0 h-full border-x-2 border-dashed border-red-500 bg-red-500/30"
            style={{ left, width }}
          />
        );
      })}
      {marks.highlights.map((h, i) => {
        const left = h.from * pxPerSec;
        const width = Math.max(2, (h.to - h.from) * pxPerSec);
        return (
          <div
            key={`highlight-${i}`}
            data-chat-highlight
            title={h.label}
            className="pointer-events-none absolute top-0 h-full border-x-2 border-dashed border-amber-500 bg-amber-500/30"
            style={{ left, width }}
          >
            <span className="absolute left-1 top-1 text-[10px] leading-none text-amber-900">{h.label}</span>
          </div>
        );
      })}
      {Object.entries(marks.pieces).map(([clipId, mark]) => {
        const layout = layouts.find((l) => l.clip.id === clipId);
        if (!layout) return null;
        const left = layout.start * pxPerSec;
        const width = Math.max(2, (layout.end - layout.start) * pxPerSec);
        const colorClasses = mark.kind === "cut"
          ? "border-red-500 bg-red-500/30"
          : "border-amber-500 bg-amber-500/30";
        return (
          <div
            key={`piece-${clipId}`}
            data-chat-piece-mark={clipId}
            title={mark.label}
            className={`pointer-events-none absolute top-0 h-full border-x-2 border-dashed ${colorClasses}`}
            style={{ left, width }}
          />
        );
      })}
      {risks.map((risk, i) => {
        const left = risk.start * pxPerSec;
        const width = Math.max(0, (risk.end - risk.start) * pxPerSec);
        return (
          <div
            key={`risk-${i}`}
            data-chat-risk
            title={risk.why}
            className="pointer-events-none absolute top-0 h-[4px] rounded-full bg-coach-bad"
            style={{ left, width }}
          />
        );
      })}
    </div>
  );
}
