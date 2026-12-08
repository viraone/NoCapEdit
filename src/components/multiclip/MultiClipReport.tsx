"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useMultiClip } from "@/lib/multiclip/store";
import { playPiece } from "@/lib/multiclip/readSound";
import { clipName, clock } from "@/lib/multiclip/words";
import type { Recording, SoundReport, LineUp } from "@/lib/multiclip/types";
import type { PickedClip } from "@/lib/multiclip/store";
import { RecordingRow } from "./RecordingRow";
import { LaughCard } from "./LaughCard";

function ReportBody({
  report,
  lineUp,
  clips,
  notice,
  closeReport,
}: {
  report: SoundReport;
  lineUp: LineUp;
  clips: PickedClip[];
  notice: string | null;
  closeReport: () => void;
}) {
  const [playing, setPlaying] = useState<number | null>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const playCountRef = useRef(0);

  const clipById = new Map(clips.map((c) => [c.id, c]));
  const recName = (r: Recording) =>
    r.clipIds.map((id) => clipName(clipById.get(id)?.name ?? "")).join(", ");

  const n = Object.keys(lineUp.offsets).length;
  const k = report.recordings.length;
  const wordsName = recName(report.recordings[report.words]);
  const laughsName = recName(report.recordings[report.laughs]);
  const unmatchedNames = lineUp.unmatched
    .map((id) => clipName(clipById.get(id)?.name ?? ""))
    .join(", ");

  const onPlay = (i: number) => {
    if (stopRef.current) stopRef.current();
    stopRef.current = null;
    if (playing === i) {
      setPlaying(null);
      return;
    }
    const rec = report.recordings[i];
    const firstId = rec.clipIds[0];
    const clip = clipById.get(firstId);
    if (!clip || !report.longest) {
      setPlaying(null);
      return;
    }
    const token = ++playCountRef.current;
    const start = report.longest.start - (lineUp.offsets[firstId] ?? 0) - 3;
    const stop = playPiece(clip.file, start, 14, () => {
      if (playCountRef.current === token) setPlaying(null);
    });
    stopRef.current = stop;
    setPlaying(i);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeReport();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (stopRef.current) stopRef.current();
    };
  }, [closeReport]);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4">
      <div className="flex max-h-full w-full max-w-3xl flex-col overflow-y-auto rounded-2xl bg-zinc-950 p-6 text-zinc-100">
        <button
          aria-label="Close report"
          onClick={closeReport}
          className="self-end rounded-md px-2 py-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
        >
          ✕
        </button>
        <p className="text-xs uppercase tracking-widest text-zinc-500">AI COACH</p>
        <h2 className="mt-1 text-2xl font-bold">Your sound report</h2>
        <p className="mt-1 text-sm text-zinc-400">
          {n} clips · one set · {clock(report.end - report.start)} · lined up by sound
        </p>
        {lineUp.unmatched.length > 0 && (
          <p className="mt-2 text-sm text-amber-400">Not the same show, so left out: {unmatchedNames}</p>
        )}
        {notice && <p className="mt-2 text-sm text-amber-400">{notice}</p>}

        <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-900 p-4">
          <h3 className="text-sm font-semibold">The plan</h3>
          {report.words === report.laughs ? (
            <div className="mt-2 flex justify-between text-sm">
              <span>Words and laughs</span>
              <span className="text-zinc-400">{wordsName} — one recording does both</span>
            </div>
          ) : (
            <>
              <div className="mt-2 flex justify-between text-sm">
                <span>Words</span>
                <span className="text-zinc-400">{wordsName} — cleanest voice</span>
              </div>
              <div className="mt-1 flex justify-between text-sm">
                <span>Laughs</span>
                <span className="text-zinc-400">{laughsName} — fullest crowd</span>
              </div>
            </>
          )}
        </div>

        <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-900 p-4">
          <h3 className="text-sm font-semibold">Sound</h3>
          <p className="mt-2 text-sm text-zinc-300">
            You have {k} different sound {k === 1 ? "recording" : "recordings"}.
          </p>
          {report.recordings.map((r, i) =>
            r.clipIds.length > 1 ? (
              <p key={i} className="mt-1 text-sm text-zinc-400">
                {recName(r)} carry the exact same sound.
              </p>
            ) : null
          )}
          <div className="mt-3 space-y-2">
            {report.recordings.map((r, i) => (
              <RecordingRow
                key={i}
                report={report}
                index={i}
                name={recName(r)}
                playing={playing === i}
                onPlay={() => onPlay(i)}
              />
            ))}
          </div>
          {report.quieterDb >= 3 && report.words !== report.laughs && (
            <p className="mt-3 text-sm text-zinc-400">
              In your longest laugh the crowd is about {Math.round(report.quieterDb)} dB quieter on{" "}
              {wordsName} than on {laughsName}.
            </p>
          )}
        </div>

        <div className="mt-4">
          <LaughCard report={report} />
        </div>

        <p className="mt-4 text-xs text-zinc-500">
          Your videos and sound stayed on this computer. Advice on your camera angles and the coach&apos;s write-up are coming next.
        </p>
      </div>
    </div>
  );
}

export function MultiClipReport() {
  const { report, lineUp, clips, reportOpen, closeReport, notice } = useMultiClip();
  if (!reportOpen || !report || !lineUp) return null;
  return createPortal(
    <ReportBody
      report={report}
      lineUp={lineUp}
      clips={clips}
      notice={notice}
      closeReport={closeReport}
    />,
    document.body
  );
}
