"use client";

import { useRef, useEffect, useState } from "react";

type Part = { start: number; end: number };

type Item = {
  id: string;
  title: string;
  parts: Part[];
  caption: string;
  facts: string[];
};

type Props = {
  items: Item[];
  sourceAt: (t: number) => { url: string; time: number } | null;
  disabled?: boolean;
  onUse: (id: string) => void;
  onPlayStart?: () => void;
  stopKey?: number;
};

export function OpeningAudition({ items, sourceAt, disabled, onUse, onPlayStart, stopKey }: Props) {
  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});
  const runRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);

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

  return (
    <div data-testid="coach-audition" className="flex flex-col gap-3 bg-coach-dark p-4 rounded-lg">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-white">Audition your opening</h3>
        <button
          type="button"
          disabled={disabled}
          onClick={handlePlayAll}
          className="px-3 py-1.5 rounded-md text-sm font-medium bg-white/10 text-white hover:bg-white/20 transition-colors"
        >
          {playingId !== null ? "\u25a0 Stop" : "\u25b6 Play all 3 seconds"}
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {items.map((item) => {
          const src = sourceAt(item.parts[0].start);
          const isPlaying = playingId === item.id;
          return (
            <div key={item.id} data-testid={`coach-audition-${item.id}`} className="flex flex-col gap-2">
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
                <div className="absolute inset-x-0 bottom-0 bg-black/60 px-1 py-0.5 text-center text-xs font-bold text-white">
                  {item.caption}
                </div>
              </button>

              <div className="text-sm font-medium text-white">{item.title}</div>
              {item.facts.map((fact, i) => (
                <div key={i} className="text-xs text-coach-mute">
                  {fact}
                </div>
              ))}
              {item.id === "now" ? (
                <div className="text-xs text-coach-mute">In use</div>
              ) : (
                <button
                  type="button"
                  data-testid={`coach-audition-use-${item.id}`}
                  disabled={disabled}
                  onClick={() => onUse(item.id)}
                  className="px-3 py-1.5 rounded-md text-sm font-medium bg-sys-blue text-white hover:bg-sys-blue/90 transition-colors"
                >
                  Use this
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
