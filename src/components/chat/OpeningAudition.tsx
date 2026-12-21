"use client";

import { useRef, useEffect, useState } from "react";
import { RuleGate } from "./RuleGate";
import { cardMetaLine, warningTagLabels } from "@/lib/coach/popupLayout";
import { useEditor } from "@/store/editorStore";
import { useRuleGuard } from "./useRuleGuard";
import { brokenRules, type Broken } from "@/lib/coach/ruleCheck";

type Part = { start: number; end: number };

type Item = {
  id: string;
  title: string;
  parts: Part[];
  caption: string;
  facts: string[];
  badge: string;
  line: string;
  from: number;
  opening: { words: string; start: number; end: number };
};

type Props = {
  items: Item[];
  sourceAt: (t: number) => { url: string; time: number } | null;
  disabled?: boolean;
  onUse: (id: string) => void;
  onPlayStart?: () => void;
  stopKey?: number;
  layout?: "panel" | "popup";
  stills?: Record<string, string>;
};

export function OpeningAudition({ items, sourceAt, disabled, onUse, onPlayStart, stopKey, layout = "panel", stills }: Props) {
  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});
  const runRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const projectId = useEditor((s) => s.project?.id);
  const rules = useRuleGuard(projectId);

  const stopAll = () => {
    runRef.current += 1;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    Object.values(videoRefs.current).forEach((v) => {
      if (v) {
        v.pause();
      }
    });
    setPlayingId(null);
  };

  useEffect(() => {
    return () => {
      stopAll();
    };
  }, []);

  useEffect(() => {
    runRef.current += 1;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    Object.values(videoRefs.current).forEach((v) => {
      if (v) {
        v.pause();
      }
    });
  }, [stopKey]);

  const playItem = async (item: Item) => {
    stopAll();
    if (onPlayStart) {
      onPlayStart();
    }
    const run = runRef.current;
    const video = videoRefs.current[item.id];
    if (!video) {
      return;
    }
    setPlayingId(item.id);

    for (const part of item.parts) {
      if (runRef.current !== run) {
        return;
      }
      const src = sourceAt(part.start);
      if (!src) {
        continue;
      }
      video.currentTime = src.time;
      const target = src.time + (part.end - part.start);
      try {
        await video.play();
      } catch {
        return;
      }
      if (runRef.current !== run) {
        return;
      }
      await new Promise<void>((resolve) => {
        const tick = () => {
          if (runRef.current !== run) {
            resolve();
            return;
          }
          if (video.currentTime >= target || video.ended) {
            resolve();
            return;
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      });
      if (runRef.current !== run) {
        return;
      }
      video.pause();
    }
    if (runRef.current === run) {
      setPlayingId(null);
    }
  };

  const playAll = async () => {
    stopAll();
    if (onPlayStart) {
      onPlayStart();
    }
    const run = runRef.current;
    for (const item of items) {
      if (runRef.current !== run) {
        return;
      }
      const video = videoRefs.current[item.id];
      if (!video) {
        continue;
      }
      setPlayingId(item.id);
      for (const part of item.parts) {
        if (runRef.current !== run) {
          return;
        }
        const src = sourceAt(part.start);
        if (!src) {
          continue;
        }
        video.currentTime = src.time;
        const target = src.time + (part.end - part.start);
        try {
          await video.play();
        } catch {
          return;
        }
        if (runRef.current !== run) {
          return;
        }
        await new Promise<void>((resolve) => {
          const tick = () => {
            if (runRef.current !== run) {
              resolve();
              return;
            }
            if (video.currentTime >= target || video.ended) {
              resolve();
              return;
            }
            rafRef.current = requestAnimationFrame(tick);
          };
          rafRef.current = requestAnimationFrame(tick);
        });
        if (runRef.current !== run) {
          return;
        }
        video.pause();
      }
    }
    if (runRef.current === run) {
      setPlayingId(null);
    }
  };

  const handlePlayAll = () => {
    if (playingId !== null) {
      stopAll();
    } else {
      playAll();
    }
  };

  if (layout === "popup") {
    const renderPopupCard = (item: Item, guard?: (run: () => void) => void, broken: Broken[] = []) => {
      const src = sourceAt(item.parts[0].start);
      const isPlaying = playingId === item.id;
      const still = stills?.[item.id];
      const { meta, warnings: factWarnings, notes } = cardMetaLine(item.from, item.facts);
      const ruleWarnings = warningTagLabels(broken);
      const allWarnings = [...ruleWarnings, ...factWarnings.filter((w) => !ruleWarnings.some((r) => r.toLowerCase() === w.toLowerCase()))];

      return (
        <div
          data-testid={`coach-audition-${item.id}`}
          className={`flex flex-col h-full rounded-xl p-2.5 bg-[#242426] ${item.id === "now" ? "border-2 border-sys-blue" : "border border-white/10"}`}
        >
          <button
            type="button"
            aria-label={`Play ${item.title}`}
            disabled={disabled}
            onClick={() => playItem(item)}
            className={`relative block w-full aspect-[16/10] overflow-hidden rounded-lg mb-2.5 bg-[#2c2c2e] focus-visible:outline focus-visible:outline-2 focus-visible:outline-sys-blue ${isPlaying ? "ring-2 ring-green-500" : ""}`}
          >
            {src ? (
              <video
                ref={(el) => {
                  videoRefs.current[item.id] = el;
                }}
                playsInline
                preload="auto"
                poster={still}
                src={src.url}
                onLoadedMetadata={(e) => {
                  e.currentTarget.currentTime = src.time;
                }}
                className="h-full w-full object-cover bg-black"
              />
            ) : null}
            {!isPlaying && still ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                data-testid={`coach-audition-still-${item.id}`}
                src={still}
                alt=""
                className="pointer-events-none absolute inset-0 h-full w-full object-cover"
              />
            ) : null}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="h-9 w-9 rounded-full bg-black/65 border border-white/25 text-white text-xs flex items-center justify-center">
                {isPlaying ? "\u25a0" : "\u25b6"}
              </span>
            </div>
            <div
              data-testid={`coach-audition-badge-${item.id}`}
              className={`absolute top-1.5 left-1.5 rounded-full px-2 py-0.5 text-[11px] ${item.id === "now" ? "bg-green-500 text-black font-semibold" : "bg-black/75 text-white font-medium"}`}
            >
              {item.id === "now" ? item.badge : item.title}
            </div>
          </button>

          <div className="text-[13px] font-medium leading-snug text-white line-clamp-2 mb-1.5 min-h-[2.6em]" title={item.line}>
            &ldquo;{item.line}&rdquo;
          </div>
          <div className="text-[12px] text-coach-mute mb-2">{meta}</div>
          <div className="flex flex-wrap gap-1 mb-3">
            {allWarnings.map((w) => (
              <span
                key={w}
                data-testid="coach-choice-warning"
                className="inline-flex items-center rounded-md border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-200 leading-snug"
              >
                {"\u26a0"} {w}
              </span>
            ))}
            {notes.map((n) => (
              <span
                key={n}
                className="inline-flex items-center rounded-md border border-white/15 bg-white/5 px-2 py-0.5 text-[11px] text-coach-mute"
              >
                {n}
              </span>
            ))}
          </div>
          <div className="mt-auto pt-1">
            {item.id === "now" ? (
              <div
                data-testid="coach-audition-in-use"
                className="min-h-[32px] h-8 flex items-center justify-center rounded-lg bg-green-500/15 text-[13px] font-semibold text-green-400"
              >
                {"\u2713"} In use
              </div>
            ) : (
              <button
                type="button"
                data-testid={`coach-audition-use-${item.id}`}
                disabled={disabled}
                onClick={() => (guard ? guard(() => onUse(item.id)) : onUse(item.id))}
                className="min-h-[32px] h-8 w-full rounded-lg bg-sys-blue text-[13px] font-medium text-white hover:bg-sys-blue/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white transition-colors"
              >
                Use this
              </button>
            )}
          </div>
        </div>
      );
    };

    return (
      <div data-testid="coach-audition" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[14px] font-semibold text-white">Choose how your video starts</h3>
          <button
            type="button"
            data-testid="coach-audition-play-all"
            disabled={disabled}
            onClick={handlePlayAll}
            className="min-h-[32px] px-3 py-1 rounded-lg text-[13px] font-medium bg-white/10 text-white hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sys-blue transition-colors"
          >
            {playingId !== null ? "\u25a0 Stop" : "\u25b6 Play all"}
          </button>
        </div>
        <div data-testid="coach-audition-grid" className="grid grid-cols-1 min-[820px]:grid-cols-3 gap-3 items-stretch">
          {items.slice(0, 3).map((item) => {
            if (item.id === "now") {
              const nowBroken = brokenRules(
                {
                  words: item.opening.words,
                  seconds: item.opening.end - item.opening.start,
                  label: "Opening",
                  start: item.opening.start,
                  end: item.opening.end,
                },
                rules.off
              );
              return (
                <div key={item.id} className="h-full flex flex-col">
                  {renderPopupCard(item, undefined, nowBroken)}
                </div>
              );
            }
            return (
              <RuleGate
                key={item.id}
                hideWarning
                overlay
                part="Opening"
                words={item.opening.words}
                start={item.opening.start}
                end={item.opening.end}
                className="h-full flex flex-col"
              >
                {(guard, broken) => renderPopupCard(item, guard, broken)}
              </RuleGate>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div data-testid="coach-audition" className="flex flex-col gap-3 bg-coach-dark p-4 rounded-lg">
      <div className="flex flex-col gap-1">
        <h3 className="text-[15px] font-medium text-white">Choose how your video starts</h3>
        <p className="text-[13px] text-coach-mute">Each clip is a different first line. Tap one to watch its first 3 seconds.</p>
      </div>
      <div className="flex items-center justify-end">
        <button
          type="button"
          disabled={disabled}
          onClick={handlePlayAll}
          className="px-3 py-1.5 rounded-md text-[15px] font-medium bg-white/10 text-white hover:bg-white/20 transition-colors"
        >
          {playingId !== null ? "■ Stop" : "▶ Play all"}
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {items.map((item) => {
          const src = sourceAt(item.parts[0].start);
          const isPlaying = playingId === item.id;
          const cardContent = (guard?: (run: () => void) => void) => (
            <div data-testid={`coach-audition-${item.id}`} className="flex flex-col gap-2">
              <button
                type="button"
                aria-label={`Play ${item.title}`}
                disabled={disabled}
                onClick={() => playItem(item)}
                className={`relative block w-full aspect-[9/16] overflow-hidden rounded-md border-2 ${
                  isPlaying ? "border-green-500" : "border-transparent"
                }`}
              >
                {src ? (
                  <video
                    ref={(el) => {
                      videoRefs.current[item.id] = el;
                    }}
                    playsInline
                    preload="auto"
                    src={src.url}
                    onLoadedMetadata={(e) => {
                      e.currentTarget.currentTime = src.time;
                    }}
                    className="h-full w-full object-contain bg-black"
                  />
                ) : (
                  <div className="h-full w-full bg-black" />
                )}
                <div
                  data-testid={`coach-audition-badge-${item.id}`}
                  className={`absolute top-1 left-1 px-1.5 py-0.5 rounded-full text-[13px] font-medium ${
                    item.id === "now" ? "bg-green-500 text-black" : "bg-black/70 text-white"
                  }`}
                >
                  {item.badge}
                </div>
                <div className="absolute inset-x-0 bottom-0 bg-black/60 px-1 py-0.5 text-center text-[13px] font-bold text-white">
                  {item.caption}
                </div>
              </button>

              <div className="text-[15px] font-medium text-white">{item.title}</div>
              <div className="text-[13px] text-white">“{item.line}”</div>
              <div className="text-[13px] text-coach-mute">
                From {Math.floor(item.from / 60)}:{String(Math.floor(item.from % 60)).padStart(2, "0")} in your video
              </div>
              {item.facts.map((fact, i) => (
                <div key={i} className="text-[13px] text-coach-mute">
                  {fact}
                </div>
              ))}
              {item.id === "now" ? (
                <div className="mt-auto text-[13px] text-green-500">✓ In use</div>
              ) : (
                <button
                  type="button"
                  data-testid={`coach-audition-use-${item.id}`}
                  disabled={disabled}
                  onClick={() => guard ? guard(() => onUse(item.id)) : onUse(item.id)}
                  className="mt-auto px-3 py-1.5 rounded-md text-[15px] font-medium bg-sys-blue text-white hover:bg-sys-blue/90 transition-colors"
                >
                  Use this
                </button>
              )}
            </div>
          );

          if (item.id === "now") {
            return (
              <div key={item.id}>
                {cardContent()}
              </div>
            );
          }

          return (
            <RuleGate
              key={item.id}
              overlay
              part="Opening"
              words={item.opening.words}
              start={item.opening.start}
              end={item.opening.end}
              className="flex flex-col gap-2"
            >
              {(guard) => cardContent(guard)}
            </RuleGate>
          );
        })}
      </div>
    </div>
  );
}
