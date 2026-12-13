"use client";

import { useState, useEffect, useRef } from "react";
import { BestPart } from "@/lib/chat/chatBridge";
import { clock, goalLine, pieceHeading, checkGroups } from "@/lib/coach/pickCard";
import { PICK_RULE_NOTE } from "@/lib/coach/auditRule";
import { currentBanner } from "@/lib/coach/banner";
import { useEditor } from "@/store/editorStore";
import { previewPiece } from "@/lib/coach/previewPiece";
import { engine } from "@/lib/playback/engine";

const COLORS = ["#8fb8ff", "#5fe0a8", "#c99bff", "#ffc14d"];

// The store's setPlaying only flips a flag: the engine is what really plays.
const PLAYER = {
  getState: () => ({ ...useEditor.getState(), setPlaying: (on: boolean) => (on ? engine.play() : engine.pause()) }),
  subscribe: useEditor.subscribe,
};

export function LengthNumbers({
  from,
  to,
  min,
  max,
}: {
  from: number;
  to?: number;
  min: number;
  max: number;
}) {
  const goal = to !== undefined ? goalLine(to, min, max) : null;

  return (
    <div className="flex flex-wrap items-baseline gap-2">
      <span className={`text-xl ${to !== undefined ? "line-through" : ""}`}>
        {clock(from)}
      </span>
      <span className="text-coach-mute">→</span>
      {to !== undefined ? (
        <>
          <span className="text-3xl font-medium">{Math.round(to)} s</span>
          {goal && (
            <span className={goal.ok ? "text-[#5fe0a8]" : "text-coach-warn"}>
              {goal.text}
            </span>
          )}
        </>
      ) : (
        <span className="text-2xl font-medium">{min} to {max} s</span>
      )}
    </div>
  );
}

export function PickCard({
  pick,
  frames,
  videoSeconds,
  min,
  max,
  videoChanged,
}: {
  pick: BestPart;
  frames: Record<number, string>;
  videoSeconds: number;
  min: number;
  max: number;
  videoChanged: boolean;
}) {
  const totalSec = pick.pieces.reduce((sum, p) => sum + (p.end - p.start), 0);
  const groups = checkGroups(pick.checks, max);
  const project = useEditor((s) => s.project);
  const hasTitle = project ? (currentBanner(project)?.text ?? pick.screenWords) !== pick.screenWords : false;

  const [playingIdx, setPlayingIdx] = useState<number | null>(null);
  const stopRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      if (stopRef.current) {
        stopRef.current();
        stopRef.current = null;
      }
    };
  }, []);

  function handlePlayClick(i: number) {
    if (videoChanged) return;
    if (playingIdx === i) {
      if (stopRef.current) {
        stopRef.current();
        stopRef.current = null;
      }
      setPlayingIdx(null);
      return;
    }
    if (stopRef.current) {
      stopRef.current();
      stopRef.current = null;
    }
    const piece = pick.pieces[i];
    const stop = previewPiece(PLAYER, piece, () => {
      setPlayingIdx(null);
      stopRef.current = null;
    });
    stopRef.current = stop;
    setPlayingIdx(i);
  }

  return (
    <div className="flex flex-col gap-2.5">
      <LengthNumbers from={videoSeconds} to={totalSec} min={min} max={max} />

      <div className="flex gap-[3px] h-[10px]">
        {pick.pieces.map((p, i) => (
          <div
            key={i}
            className="rounded"
            style={{
              flexGrow: p.end - p.start,
              backgroundColor: COLORS[i % COLORS.length],
            }}
          />
        ))}
      </div>

      {pick.screenWords && pick.screenWords.trim() !== "" && (
        <div data-testid="coach-screen-words" className="rounded-[10px] bg-black/25 p-2.5">
          {hasTitle ? (
            <div className="text-[13px] text-coach-mute">Your title stays.</div>
          ) : (
            <>
              <div className="text-[11px] text-coach-mute">Words on screen</div>
              <div className="text-[13px]">&ldquo;{pick.screenWords}&rdquo;</div>
              <div className="text-[11px] text-coach-mute">shown for the first 5 seconds</div>
            </>
          )}
        </div>
      )}

      {pick.pieces.map((piece, i) => {
        const color = COLORS[i % COLORS.length];
        const frame = frames[piece.start];
        const rawWords = piece.words || "";
        const heading = pieceHeading(i, piece);
        const isPlaying = playingIdx === i;
        const canPlay = !videoChanged;

        return (
          <button
            key={i}
            type="button"
            data-testid="coach-piece"
            aria-label={`Play section ${i + 1}`}
            disabled={!canPlay}
            onClick={() => handlePlayClick(i)}
            className={`rounded-[10px] bg-black/25 p-2.5 flex gap-3 w-full text-left cursor-pointer hover:bg-black/35 ${isPlaying ? "bg-black/45" : ""}`}
            style={{ borderLeft: `3px solid ${color}` }}
          >
            {frame ? (
              <img
                src={frame}
                alt=""
                className="w-[46px] h-[74px] object-cover rounded"
              />
            ) : (
              <div className="w-[46px] h-[74px] rounded bg-coach-raise" />
            )}
            <div className="flex flex-col flex-1">
              <div className="flex justify-between items-center">
                <div className="text-[11px]" style={{ color }}>
                  {heading}
                </div>
                <div className="text-[11px] text-coach-mute">
                  {isPlaying ? "■ Stop" : "▶ Play"}
                </div>
              </div>
              <div className="text-[13px]">
                &ldquo;{rawWords}&rdquo;
              </div>
            </div>
          </button>
        );
      })}

      {groups.toFix.length > 0 && (
        <div className="rounded-[10px] bg-[#2b2414] px-3 py-2.5">
          <div className="text-coach-warn font-medium">
            ⚠ {groups.toFix.length} thing{groups.toFix.length === 1 ? "" : "s"} to check
          </div>
          {groups.toFix.map((item, i) => (
            <div key={i} data-testid="coach-check" className="text-[#ffe2a8]">
              {item}
            </div>
          ))}
        </div>
      )}

      {groups.passed.length > 0 && (
        <div className="flex flex-wrap gap-x-1.5 text-[#5fe0a8]">
          <span>✓ </span>
          {groups.passed.map((label, i) => (
            <span key={i} data-testid="coach-check">
              {label}
              {i < groups.passed.length - 1 ? " · " : ""}
            </span>
          ))}
        </div>
      )}

      {groups.notChecked.map((item, i) => (
        <div key={i} data-testid="coach-check" className="text-coach-mute">
          {item}
        </div>
      ))}

      <details>
        <summary className="cursor-pointer text-coach-mute">Why these pieces?</summary>
        <div className="text-coach-mute">{pick.why}</div>
        <p data-testid="coach-pick-rule" className="text-coach-mute">
          {PICK_RULE_NOTE}
        </p>
      </details>
    </div>
  );
}
