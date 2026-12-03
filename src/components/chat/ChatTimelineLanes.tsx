"use client";
import { memo, useMemo } from "react";
import type { VideoProject } from "@/lib/models/project";
import { soundSpans, captionSpans, wordSpans, musicSpans, type TimelinePiece } from "@/lib/chat/timelineModel";
import { fmtTime } from "@/lib/chat/reelFacts";
import { AudioWaveform } from "@/components/timeline/AudioWaveform";
import type { TimelineMarks } from "@/lib/chat/timelineMarks";

export const LANE_ROWS = [
  { name: "Sound", height: 34 },
  { name: "Captions", height: 24 },
  { name: "On screen", height: 26 },
  { name: "Music", height: 26 },
];

interface Props {
  project: VideoProject;
  pieces: TimelinePiece[];
  duration: number;
  contentWidth: number;
  marks: TimelineMarks;
}

function ChatTimelineLanesImpl({ project, pieces, duration, contentWidth, marks }: Props) {
  const sounds = useMemo(() => soundSpans(pieces), [pieces]);
  const captions = useMemo(() => captionSpans(project), [project]);
  const words = useMemo(() => wordSpans(project), [project]);
  const music = useMemo(() => musicSpans(project, duration), [project, duration]);

  const mutedClips = useMemo(() => {
    const set = new Set<string>();
    for (const p of pieces) {
      if (p.clip.volume === 0) set.add(p.clipId);
    }
    return set;
  }, [pieces]);

  const captionsVisible = project.captions.visible;
  const musicMuted = music ? music.volume === 0 : false;

  return (
    <div className="flex flex-col">
      {/* Sound row */}
      <div className="relative border-b border-sys-gray4" style={{ height: LANE_ROWS[0].height }} data-chat-lane="sound">
        {sounds.length === 0 ? (
          <span className="absolute left-1 top-1/2 -translate-y-1/2 text-[10px] text-label-3">No sound</span>
        ) : (
          sounds.map((s) => {
            const left = (s.start / duration) * contentWidth;
            const width = ((s.end - s.start) / duration) * contentWidth;
            if (width < 4) return null;
            const isMuted = mutedClips.has(s.clipId);
            return (
              <div
                key={s.clipId}
                className="absolute top-0 overflow-hidden rounded"
                style={{ left, width, height: LANE_ROWS[0].height, opacity: isMuted ? 0.4 : 1 }}
                title={isMuted ? "Muted" : undefined}
              >
                <AudioWaveform
                  assetId={s.assetId}
                  inPoint={s.inPoint}
                  outPoint={s.outPoint}
                  width={width}
                  height={30}
                />
              </div>
            );
          })
        )}
      </div>

      {/* Captions row */}
      <div className="relative border-b border-sys-gray4" style={{ height: LANE_ROWS[1].height }} data-chat-lane="captions">
        {captions.length === 0 ? (
          <span className="absolute left-1 top-1/2 -translate-y-1/2 text-[10px] text-label-3">No captions</span>
        ) : (
          captions.map((c) => {
            const left = (c.start / duration) * contentWidth;
            const width = ((c.end - c.start) / duration) * contentWidth;
            const w = Math.max(2, width - 1);
            const title = `${c.text} (${fmtTime(c.start)})`;
            const marked = marks.cues.includes(c.id);
            return (
              <div
                key={c.id}
                data-chat-caption={c.id}
                data-chat-mark={marked ? "change" : undefined}
                className={`absolute top-0 overflow-hidden rounded bg-sys-gray3 ${marked ? "outline outline-1 outline-dashed outline-amber-500" : ""}`}
                style={{ left, width: w, height: LANE_ROWS[1].height, opacity: captionsVisible ? 1 : 0.4 }}
                title={title}
              >
                {w >= 28 && (
                  <span className="block truncate px-1 text-[9px] leading-[24px] text-label-2">
                    {c.text}
                  </span>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* On screen row */}
      <div className="relative border-b border-sys-gray4" style={{ height: LANE_ROWS[2].height }} data-chat-lane="words">
        {words.length === 0 ? (
          <span className="absolute left-1 top-1/2 -translate-y-1/2 text-[10px] text-label-3">No words on screen</span>
        ) : (
          words.map((w) => {
            const left = (w.start / duration) * contentWidth;
            const width = ((w.end - w.start) / duration) * contentWidth;
            const title = `${w.words} (${fmtTime(w.start)})`;
            const marked = marks.texts.includes(w.id);
            return (
              <div
                key={w.id}
                data-chat-words={w.id}
                data-chat-mark={marked ? "change" : undefined}
                className={`absolute top-0 overflow-hidden rounded bg-amber-500/30 ${marked ? "outline outline-1 outline-dashed outline-amber-500" : ""}`}
                style={{ left, width: Math.max(0, width), height: LANE_ROWS[2].height }}
                title={title}
              >
                {width >= 24 && (
                  <span className="block truncate px-1 text-[9px] leading-[26px] text-amber-200">
                    {w.words}
                  </span>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Music row */}
      <div className="relative border-b border-sys-gray4" style={{ height: LANE_ROWS[3].height }} data-chat-lane="music">
        {!music || music.spans.length === 0 ? (
          <span className="absolute left-1 top-1/2 -translate-y-1/2 text-[10px] text-label-3">No music</span>
        ) : (
          <>
            {music.spans.map((span, i) => {
              const left = (span.start / duration) * contentWidth;
              const width = ((span.end - span.start) / duration) * contentWidth;
              const marked = marks.music !== null;
              return (
                <div
                  key={i}
                  data-chat-music={music.assetId}
                  data-chat-mark={marked ? "music" : undefined}
                  className={`absolute top-0 overflow-hidden rounded bg-green-500/30 ${marked ? "outline outline-1 outline-dashed outline-amber-500" : ""}`}
                  style={{ left, width: Math.max(0, width), height: LANE_ROWS[3].height, opacity: musicMuted ? 0.4 : 1 }}
                >
                  <AudioWaveform
                    assetId={music.assetId}
                    inPoint={span.from}
                    outPoint={span.to}
                    width={width}
                    height={22}
                  />
                  {i === 0 && width >= 24 && (
                    <span className="absolute top-0 left-0 truncate px-1 text-[9px] leading-[26px] text-green-200">
                      {music.name}
                    </span>
                  )}
                </div>
              );
            })}
            {marks.music !== null && (
              <span className="absolute left-28 top-1/2 -translate-y-1/2 truncate rounded-full bg-black/70 px-1.5 py-0.5 text-[9px] text-amber-400">
                {marks.music}
              </span>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export const ChatTimelineLanes = memo(ChatTimelineLanesImpl);
