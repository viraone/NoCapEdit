"use client";

import { Copy, Play, Repeat } from "lucide-react";
import type { VideoProject } from "@/lib/models/project";
import { useClipInsights } from "@/lib/edit/useClipInsights";
import type { ClipInsights } from "@/lib/edit/useClipInsights";
import { copyText, formatClock } from "@/lib/edit/clipFacts";
import { playRange } from "@/lib/edit/playRange";
import { useEditor } from "@/store/editorStore";

export function ClipInfoPanel(props: {
  insights: ClipInsights;
  onCopy: () => void;
  onPlay: () => void;
  onLoop: () => void;
}) {
  const { insights, onCopy, onPlay, onLoop } = props;
  const f = insights.facts;
  if (!f) return null;

  const speedFadeParts: string[] = [];
  if (f.speed !== 1) speedFadeParts.push(`${f.speed}×`);
  if (f.fadeIn > 0) speedFadeParts.push(`fades in over ${f.fadeIn.toFixed(2)} s`);
  if (f.fadeOut > 0) speedFadeParts.push(`fades into the next clip over ${f.fadeOut.toFixed(2)} s`);
  const speedFadeText = speedFadeParts.length > 0 ? speedFadeParts.join(", ") : "Normal speed, no fade";

  return (
    <div
      role="group"
      aria-label="Clip details"
      className="py-1 text-[13px] text-white"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 px-3 pb-2">
        <div className="min-w-0">
          <div className="font-semibold">
            Clip {f.index + 1} of {f.count} · {f.duration.toFixed(1)} s
          </div>
          <div className="max-w-[240px] truncate text-white/60">{f.name}</div>
        </div>
        <button
          type="button"
          className="flex shrink-0 items-center gap-1 rounded px-2 py-1 text-[12px] text-white/80 hover:bg-white/10"
          onClick={onCopy}
        >
          <Copy size={12} />
          Copy details
        </button>
      </div>

      {/* When */}
      <div className="border-t border-white/10">
        <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-white/50">
          When
        </div>
        <div className="px-3 pb-2">
          <div className="flex justify-between gap-2">
            <span className="text-white/60">On timeline</span>
            <span className="font-mono">
              {formatClock(f.start)} → {formatClock(f.end)}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-white/60">In the source</span>
            <span className="font-mono">
              {formatClock(f.sourceStart)} → {formatClock(f.sourceEnd)}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-white/60">Speed and fades</span>
            <span>{speedFadeText}</span>
          </div>
        </div>
      </div>

      {/* Captions while it plays */}
      <div className="border-t border-white/10">
        <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-white/50">
          Captions while it plays
        </div>
        <div className="px-3 pb-2">
          {f.captions.length === 0 ? (
            <div className="text-white/60">No caption covers this clip.</div>
          ) : (
            f.captions.map((c) => (
              <div key={c.id} className="flex flex-wrap items-baseline gap-x-2">
                <span>&ldquo;{c.text}&rdquo;</span>
                <span className="text-white/60">
                  {formatClock(c.start)}–{formatClock(c.end)}
                </span>
                {c.cutAtStart && <span className="text-[11px] text-white/60">starts before this clip</span>}
                {c.cutAtEnd && <span className="text-[11px] text-white/60">goes on after this clip</span>}
              </div>
            ))
          )}

          {insights.heard === null ? (
            <div className="mt-2">
              <div className="text-white/60">Not checked against the spoken words yet.</div>
              {insights.listen.state === "running" ? (
                <div className="mt-1 text-white/60">
                  Listening… {insights.listen.message}
                </div>
              ) : (
                <button
                  type="button"
                  className="mt-1 rounded px-2 py-1 text-[12px] text-white/80 hover:bg-white/10"
                  onClick={insights.startListening}
                >
                  Check the spoken words
                </button>
              )}
              {insights.listen.state === "failed" && (
                <div className="mt-1 text-amber-300">{insights.listen.message}</div>
              )}
            </div>
          ) : insights.missing.length > 0 ? (
            <div className="mt-2 rounded-md bg-amber-500/20 px-2 py-1 text-amber-200">
              Heard but not shown: &ldquo;{insights.missing.map((w) => w.text).join(" ")}&rdquo; at{" "}
              {formatClock(insights.missing[0].start)}.
            </div>
          ) : (
            <div className="mt-2 text-emerald-300">Every spoken word here has a caption.</div>
          )}
        </div>
      </div>

      {/* What you hear */}
      <div className="border-t border-white/10">
        <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-white/50">
          What you hear
        </div>
        <div className="px-3 pb-2">
          {f.soundSource === "none" ? (
            <div className="text-white/60">This clip has no sound.</div>
          ) : insights.levels === null ? (
            <div className="text-white/60">Sound not measured yet.</div>
          ) : (
            <>
              <div className="mb-1 rounded bg-white/5">
                <svg
                  viewBox="0 0 40 10"
                  preserveAspectRatio="none"
                  className="block w-full text-sky-300"
                  style={{ height: 28 }}
                >
                  {insights.levels.map((level, i) => {
                    const h = Math.max(0.2, level * 10);
                    const y = (10 - h) / 2;
                    return <rect key={i} x={i} y={y} width={0.8} height={h} fill="currentColor" />;
                  })}
                </svg>
              </div>
              <div>
                {insights.silent ? (
                  <>
                    Its own sound is silent.
                    {f.fadeIn > 0 && (
                      <> The clip before it keeps playing under the first {f.fadeIn.toFixed(2)} s.</>
                    )}
                  </>
                ) : f.soundSource === "cleaned" ? (
                  "Its own sound plays (voice cleaned up)."
                ) : (
                  "Its own sound plays."
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Cut check */}
      {insights.edges !== null && (
        <div className="border-t border-white/10">
          <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-white/50">
            Cut check
          </div>
          <div className="flex flex-wrap gap-1 px-3 pb-2">
            {insights.edges.cutAtStart && (
              <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[12px] text-amber-200">
                &ldquo;{insights.edges.cutAtStart.text}&rdquo; is cut in half at the start
              </span>
            )}
            {insights.edges.cutAtEnd && (
              <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[12px] text-amber-200">
                &ldquo;{insights.edges.cutAtEnd.text}&rdquo; is cut in half at the end
              </span>
            )}
            {!insights.edges.cutAtStart && !insights.edges.cutAtEnd && (
              <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[12px] text-emerald-300">
                No word cut in half
              </span>
            )}
            {insights.edges.startsMidSentence === true && (
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-[12px] text-white/80">
                Starts mid-sentence
              </span>
            )}
            {insights.edges.endsMidSentence === true && (
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-[12px] text-white/80">
                Ends mid-sentence
              </span>
            )}
          </div>
        </div>
      )}

      {/* Where it comes from */}
      {insights.usage !== null && insights.usage.length > 0 && (
        <div className="border-t border-white/10">
          <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-white/50">
            Where it comes from
          </div>
          <div className="px-3 pb-2">
            <svg
              viewBox="0 0 100 8"
              preserveAspectRatio="none"
              className="block w-full"
              style={{ height: 14 }}
            >
              <rect x={0} y={0} width={100} height={8} fill="white" fillOpacity={0.1} />
              {insights.usage.used.map((r, i) => (
                <rect
                  key={i}
                  x={(r.start / insights.usage!.length) * 100}
                  y={0}
                  width={((r.end - r.start) / insights.usage!.length) * 100}
                  height={8}
                  fill="white"
                  fillOpacity={0.55}
                />
              ))}
              <rect
                x={(f.sourceStart / insights.usage.length) * 100}
                y={0}
                width={Math.max(1, ((f.sourceEnd - f.sourceStart) / insights.usage.length) * 100)}
                height={8}
                fill="none"
                stroke="#7dd3fc"
                strokeWidth={0.8}
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            <div className="mt-1 text-white/60">
              {Math.round(insights.usage.usedSeconds)} s of {formatClock(insights.usage.length)} used ·{" "}
              {insights.usage.unused.length} unused{" "}
              {insights.usage.unused.length === 1 ? "stretch" : "stretches"} over 5 s
            </div>
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="border-t border-white/10">
        <button
          type="button"
          className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-white/10"
          onClick={onPlay}
        >
          <Play size={14} />
          Play just this clip
        </button>
        <button
          type="button"
          className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-white/10"
          onClick={onLoop}
        >
          <Repeat size={14} />
          Loop 3 s around the start
        </button>
      </div>
    </div>
  );
}

export function ClipInfoSection(props: { project: VideoProject; clipId: string; onDone: () => void }) {
  const insights = useClipInsights(props.project, props.clipId);
  const f = insights.facts;
  if (!f) return null;

  const onCopy = () => {
    if (f) void navigator.clipboard?.writeText(copyText(f));
    useEditor.getState().setNotice("Clip details copied.");
    props.onDone();
  };
  const onPlay = () => {
    playRange(f.start, f.end, false);
    props.onDone();
  };
  const onLoop = () => {
    playRange(Math.max(0, f.start - 1.5), f.start + 1.5, true);
    props.onDone();
  };

  return <ClipInfoPanel insights={insights} onCopy={onCopy} onPlay={onPlay} onLoop={onLoop} />;
}
