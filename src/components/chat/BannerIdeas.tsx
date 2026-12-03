"use client";
import { useEffect, useState } from "react";
import { useEditor } from "@/store/editorStore";
import { useCoach } from "@/lib/coach/coachStore";
import { bannerProblem, putBanner, currentBanner } from "@/lib/coach/banner";
import { layoutClips } from "@/lib/models/timeline";
import { grabFrames } from "@/lib/coach/grabFrames";
import { activeMoment } from "@/components/timeline/useActiveMoment";

export function BannerIdeas() {
  const ai = useCoach((s) => s.ai);
  const project = useEditor((s) => s.project);
  const [whole, setWhole] = useState(false);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const ideas = (ai?.banners ?? []).filter((b) => bannerProblem(b.text) === null);
  const ideaTexts = ideas.map((b) => b.text).join("|");

  useEffect(() => {
    let cancelled = false;
    if (!project || ideas.length === 0) {
      return;
    }
    const run = async () => {
      const duration = layoutClips(project.clips).reduce((max, l) => Math.max(max, l.end), 0);
      for (const idea of ideas) {
        if (cancelled) return;
        try {
          const copy = structuredClone(useEditor.getState().project!);
          putBanner(copy, idea.text, whole, duration);
          const frames = await grabFrames(copy, useEditor.getState().assetUrls, [0]);
          if (cancelled) return;
          const jpeg = frames[0]?.jpeg;
          if (jpeg) {
            setPreviews((prev) => ({ ...prev, [idea.text]: jpeg }));
          }
        } catch {
          // ignore failures
        }
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ideaTexts, whole]);

  if (!ai || ai.banners.length === 0 || !project) return null;

  const duration = layoutClips(project.clips).reduce((max, l) => Math.max(max, l.end), 0);
  const current = currentBanner(project);

  const apply = (text: string) => {
    if (activeMoment() !== null) {
      setError("Close the open moment first.");
      return;
    }
    setError(null);
    const s = useEditor.getState();
    if (!s.project) return;
    s.update((draft) => putBanner(draft, text, whole, duration));
    s.seek(0);
  };

  return (
    <div className="mt-2 rounded-lg border border-sys-gray4 bg-sys-gray5 p-2" data-banner-ideas>
      <p className="text-[12px] font-semibold text-white">Banner ideas</p>
      <div className="mt-1 flex gap-1">
        <button
          type="button"
          data-banner-whole="false"
          aria-pressed={!whole}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setWhole(false)}
          className={
            "rounded px-2 py-0.5 text-[11px] font-medium " +
            (!whole ? "bg-sys-blue text-white" : "bg-sys-gray4 text-label-1")
          }
        >
          First 5 seconds
        </button>
        <button
          type="button"
          data-banner-whole="true"
          aria-pressed={whole}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setWhole(true)}
          className={
            "rounded px-2 py-0.5 text-[11px] font-medium " +
            (whole ? "bg-sys-blue text-white" : "bg-sys-gray4 text-label-1")
          }
        >
          Whole video
        </button>
      </div>
      <div className="mt-2 space-y-2">
        {ideas.map((idea) => {
          const isOn = current !== null && current.text === idea.text && current.whole === whole;
          return (
            <div key={idea.text} data-banner-idea className="flex gap-2">
              <div className="shrink-0">
                {previews[idea.text] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    data-banner-preview
                    src={previews[idea.text]}
                    alt=""
                    className="h-[110px] w-auto rounded object-cover"
                  />
                ) : (
                  <div className="h-[110px] w-[62px] rounded bg-sys-gray4" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-bold text-white">{idea.text}</p>
                <p className="text-[11px] text-label-3">{idea.why}</p>
                <div className="mt-1">
                  {isOn ? (
                    <button
                      type="button"
                      disabled
                      onMouseDown={(e) => e.preventDefault()}
                      className="rounded bg-sys-gray4 px-2 py-1 text-[12px] font-medium text-label-3"
                    >
                      On the video
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-banner-apply
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => apply(idea.text)}
                      className="rounded bg-sys-blue px-2 py-1 text-[12px] font-medium text-white hover:bg-sys-blue/90"
                    >
                      Apply
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {error && <p className="mt-1 text-[11px] text-sys-red">{error}</p>}
      {current && (
        <p className="mt-1 text-[10px] text-label-3">
          Added at the top, clear of Instagram&apos;s buttons. Undo is under the video.
        </p>
      )}
    </div>
  );
}
