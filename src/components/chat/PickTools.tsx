"use client";

import { useRef, useEffect, useState } from "react";
import { VideoMap } from "@/components/chat/VideoMap";
import type { usePickTools } from "@/components/chat/usePickTools";
import { hookIndex, playOrder } from "@/lib/coach/hookView";
import { playParts } from "@/lib/coach/playParts";
import { partsOf } from "@/lib/coach/spanParts";
import { PLAYER } from "@/lib/coach/previewPlayer";
import type { BestPart } from "@/lib/chat/chatBridge";
import type { Span } from "@/lib/coach/editPiece";

export function PickTools({
  tools,
  pieces,
  hookFirst,
  videoSeconds,
  disabled,
  onChangeSpans,
  hideMap,
}: {
  tools: ReturnType<typeof usePickTools>;
  pieces: BestPart["pieces"];
  hookFirst: boolean;
  videoSeconds: number;
  disabled: boolean;
  onChangeSpans: (spans: Span[]) => void;
  hideMap?: boolean;
}) {
  const stopRef = useRef<(() => void) | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    return () => {
      if (stopRef.current) {
        stopRef.current();
      }
    };
  }, []);

  const order = playOrder(pieces, hookFirst && hookIndex(pieces) >= 1);

  const stopPlay = () => {
    if (stopRef.current) {
      stopRef.current();
      stopRef.current = null;
    }
    setPlaying(false);
  };

  const startPlay = (parts: { start: number; end: number }[]) => {
    if (stopRef.current) {
      stopRef.current();
    }
    const stop = playParts(PLAYER, parts, () => {
      stopRef.current = null;
      setPlaying(false);
    });
    stopRef.current = stop;
    setPlaying(true);
  };

  const handleWatchCut = () => {
    if (playing) {
      stopPlay();
    } else {
      const parts = order.flatMap((i) => partsOf(pieces[i]));
      startPlay(parts);
    }
  };

  const handlePlayPiece = (index: number) => {
    const parts = partsOf(pieces[index]);
    startPlay(parts);
  };

  return (
    <div className="flex flex-col gap-3 bg-coach-dark p-4 rounded-lg">
      <div className="flex flex-wrap gap-2">
        {tools.versions.length > 1 &&
          tools.versions.map((v) => {
            const isPressed = v.id === tools.chosen;
            const label = `${v.id.charAt(0).toUpperCase() + v.id.slice(1)} \u00b7 ${Math.round(v.seconds)} s`;
            const testId = `coach-length-${v.id}`;
            return (
              <button
                key={v.id}
                type="button"
                data-testid={testId}
                aria-pressed={isPressed}
                disabled={disabled}
                onClick={() => tools.choose(v.id)}
                className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                  isPressed
                    ? "bg-sys-blue text-white"
                    : "border border-white/25 text-coach-mute hover:bg-white/10"
                }`}
              >
                {label}
              </button>
            );
          })}
        <button
          type="button"
          data-testid="coach-watch-cut"
          disabled={disabled}
          onClick={handleWatchCut}
          className="px-3 py-1.5 rounded-md text-sm font-medium bg-white/10 text-white hover:bg-white/20 transition-colors"
        >
          {playing ? "\u25a0 Stop" : "\u25b6 Watch this cut"}
        </button>
      </div>

      {!hideMap && (
        <VideoMap
          levels={tools.levels}
          gaps={tools.gaps}
          pieces={pieces.map((p) => ({ start: p.start, end: p.end, cuts: p.cuts }))}
          order={order}
          videoSeconds={videoSeconds}
          disabled={disabled}
          onChange={onChangeSpans}
          onPlay={handlePlayPiece}
        />
      )}

      {tools.cleaned ? (
        <div data-testid="coach-clean-note" className="text-[15px] text-coach-mute flex items-center gap-2">
          <span>
            ✓ Cleaned on the sound: {tools.cleaned.startsMoved} starts and {tools.cleaned.endsMoved} ends moved,{" "}
            {tools.cleaned.secondsSaved} s removed.
          </span>
          <button
            type="button"
            data-testid="coach-clean-undo"
            disabled={disabled}
            onClick={tools.undo}
            className="text-sys-blue hover:underline"
          >
            Undo
          </button>
        </div>
      ) : tools.canClean ? (
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="coach-clean"
            disabled={disabled}
            onClick={tools.clean}
            className="px-3 py-1.5 rounded-md text-sm font-medium bg-sys-blue text-white hover:bg-sys-blue/90 transition-colors"
          >
            Clean the cuts on the sound
          </button>
          {tools.secondsToSave > 0 && (
            <span className="text-sm text-coach-mute">(removes {tools.secondsToSave} s)</span>
          )}
        </div>
      ) : null}
    </div>
  );
}
