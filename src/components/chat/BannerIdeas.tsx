"use client";
import { useEffect, useState } from "react";
import { useEditor } from "@/store/editorStore";
import { useCoach } from "@/lib/coach/coachStore";
import { bannerProblem, putBanner, currentBanner, type BannerSpot } from "@/lib/coach/banner";
import { clearTitleY, addTitleAt } from "@/lib/coach/titlePlace";
import { layoutClips } from "@/lib/models/timeline";
import { grabFrames } from "@/lib/coach/grabFrames";
import { activeMoment } from "@/components/timeline/useActiveMoment";
import { isTikTok } from "@/lib/coach/audience";

export function BannerIdeas() {
  const ai = useCoach((s) => s.ai);
  const project = useEditor((s) => s.project);
  const [whole, setWhole] = useState(false);
  const [spot, setSpot] = useState<BannerSpot>(() => {
    const cb = useEditor.getState().project ? currentBanner(useEditor.getState().project!) : null;
    return cb?.spot ?? "chest";
  });
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);

  const ideas = (ai?.banners ?? []).filter((b) => bannerProblem(b.text) === null);
  const ideaTexts = ideas.map((b) => b.text).join("|");
  const tiktok = isTikTok(project);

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
          putBanner(copy, idea.text, whole, duration, spot);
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
  }, [ideaTexts, whole, spot]);

  if (!ai || ai.banners.length === 0 || !project) return null;

  const duration = layoutClips(project.clips).reduce((max, l) => Math.max(max, l.end), 0);
  const current = currentBanner(project);

  const apply = async (text: string) => {
    if (applying) return;
    if (activeMoment() !== null) {
      setError("Close the open moment first.");
      return;
    }
    setError(null);
    const s = useEditor.getState();
    if (!s.project) return;
    const projectBefore = s.project;
    setApplying(true);
    try {
      const add = (d: typeof s.project) => putBanner(d!, text, whole, duration, spot);
      const y = await clearTitleY(s.project, s.assetUrls, add);
      const s2 = useEditor.getState();
      if (s2.project !== projectBefore) return;
      s2.update((draft) => addTitleAt(draft, add, y));
      s2.seek(0);
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="mt-2 rounded-xl border border-coach-line bg-coach-card p-3" data-banner-ideas>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[16px] font-medium text-white">Banner ideas</p>
        <div className="flex flex-wrap gap-2">
          <div className="flex gap-1">
            <button
              type="button"
              data-banner-whole="false"
              aria-pressed={!whole}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setWhole(false)}
              className={
                "rounded-lg px-3.5 py-2.5 text-[14px] " +
                (!whole ? "bg-white text-coach-bg" : "bg-coach-raise text-white border border-coach-edge")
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
                "rounded-lg px-3.5 py-2.5 text-[14px] " +
                (whole ? "bg-white text-coach-bg" : "bg-coach-raise text-white border border-coach-edge")
              }
            >
              Whole video
            </button>
          </div>
          <div className="flex gap-1">
            <button
              type="button"
              data-banner-spot="chest"
              aria-pressed={spot === "chest"}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setSpot("chest")}
              className={
                "rounded-lg px-3.5 py-2.5 text-[14px] " +
                (spot === "chest" ? "bg-white text-coach-bg" : "bg-coach-raise text-white border border-coach-edge")
              }
            >
              {tiktok ? "Upper middle" : "Below face"}
            </button>
            <button
              type="button"
              data-banner-spot="top"
              aria-pressed={spot === "top"}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setSpot("top")}
              className={
                "rounded-lg px-3.5 py-2.5 text-[14px] " +
                (spot === "top" ? "bg-white text-coach-bg" : "bg-coach-raise text-white border border-coach-edge")
              }
            >
              Near the top
            </button>
          </div>
        </div>
      </div>
      <div className="mt-2 grid gap-2" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))" }}>
        {ideas.map((idea) => {
          const isOn = current !== null && current.text === idea.text && current.whole === whole && current.spot === spot;
          return (
            <div key={idea.text} data-banner-idea className="flex flex-col items-center text-center rounded-[10px] bg-coach-raise p-2">
              {previews[idea.text] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  data-banner-preview
                  src={previews[idea.text]}
                  alt=""
                  className="h-[110px] w-auto rounded-md object-cover"
                />
              ) : (
                <div className="h-[110px] w-[62px] rounded-md bg-coach-raise" />
              )}
              <p className="mt-2 text-[14px] text-white">{idea.text}</p>
              <p className="mt-1 flex-1 text-[13px] text-coach-mute">{idea.why}</p>
              <div className="mt-2 w-full">
                {isOn ? (
                  <button
                    type="button"
                    disabled
                    onMouseDown={(e) => e.preventDefault()}
                    className="w-full rounded-lg py-2.5 text-[14px] bg-coach-bg border border-coach-edge text-coach-good"
                  >
                    On the video
                  </button>
                ) : (
                  <button
                    type="button"
                    data-banner-apply
                    disabled={applying}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => apply(idea.text)}
                    className="w-full rounded-lg py-2.5 text-[14px] bg-coach-blue text-white"
                  >
                    Apply
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {error && <p className="mt-1 text-[13px] text-sys-red">{error}</p>}
      {current && (
        <p className="mt-1 text-[14px] text-coach-mute">
          Added clear of {tiktok ? "TikTok" : "Instagram"}&apos;s buttons. If it covers a face, try the other position. Undo is at the top of the window.
        </p>
      )}
    </div>
  );
}
