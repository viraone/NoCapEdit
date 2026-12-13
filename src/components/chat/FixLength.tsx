"use client";

import { useState, useEffect } from "react";
import { useCoach } from "@/lib/coach/coachStore";
import { lengthRange } from "@/lib/coach/watchVideo";
import { listenVideo, clipsKey } from "@/lib/coach/listenVideo";
import { askBestPart, type BestPart } from "@/lib/chat/chatBridge";
import { useEditor } from "@/store/editorStore";
import { activeMoment } from "@/components/timeline/useActiveMoment";
import { keepPieces } from "@/lib/coach/keepPieces";
import { grabFrames } from "@/lib/coach/grabFrames";
import { FixConfirm } from "@/components/chat/FixConfirm";
import { PickCard, LengthNumbers } from "@/components/chat/PickCard";
import { videoLength } from "@/lib/coach/projectInput";
import { currentBanner } from "@/lib/coach/banner";

export function FixLength() {
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<BestPart | null>(null);
  const [snapshot, setSnapshot] = useState<string | null>(null);
  const [videoSeconds, setVideoSeconds] = useState(0);
  const [frames, setFrames] = useState<Record<number, string>>({});

  const kind = useCoach((s) => s.watched?.kind);
  const about = useCoach((s) => s.watched?.about) ?? "";
  const { min, max } = lengthRange(kind);
  const assetUrls = useEditor((s) => s.assetUrls);
  const project = useEditor((s) => s.project);
  const currentSeconds = project ? videoLength(project) : 0;

  async function onPick() {
    setError(null);
    setPicking(true);
    try {
      const s = useEditor.getState();
      if (!s.project) {
        setError("Open a project first.");
        return;
      }
      setSnapshot(clipsKey(s.project));
      const lines = (
        await listenVideo(s.project, {
          signal: undefined,
          onProgress: () => {},
        })
      ).slice(0, 600);
      if (lines.length === 0) {
        setError("I found no speech to go by, so trim this one by hand.");
        return;
      }
      const res = await askBestPart({
        lines,
        min,
        max,
        about: about.slice(0, 600),
      });
      if (!res.ok) {
        setError(res.why);
        return;
      }
      const live = useEditor.getState().project;
      setVideoSeconds(live ? videoLength(live) : 0);
      setAnswer(res.reply);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setPicking(false);
    }
  }

  useEffect(() => {
    if (!answer) return;
    const s = useEditor.getState();
    if (!s.project) return;
    const times = answer.pieces.map((p) => p.start + 0.3);
    grabFrames(s.project, assetUrls, times, undefined, 160)
      .then((stills) => {
        const map: Record<number, string> = {};
        stills.forEach((st, i) => {
          if (st.jpeg) map[answer.pieces[i].start] = st.jpeg;
        });
        setFrames(map);
      })
      .catch(() => {});
  }, [answer, assetUrls]);

  function onYes(): string | null {
    const s = useEditor.getState();
    if (activeMoment() !== null) return "Close the open moment first.";
    if (!s.project) return "Open a project first.";
    if (clipsKey(s.project) !== snapshot)
      return "The video changed. Press No, then pick again.";
    let ok = false;
    s.update((draft) => {
      const words = answer!.screenWords;
      const shouldAddWords = words && words.trim() !== "" && currentBanner(draft) === null;
      ok = keepPieces(draft, answer!.pieces, shouldAddWords ? words : undefined);
    });
    if (ok) s.seek(0);
    return ok ? null : "That part could not be cut.";
  }

  if (!answer) {
    return (
      <div>
        {currentSeconds > max && (
          <div className="mb-2">
            <LengthNumbers from={currentSeconds} min={min} max={max} />
          </div>
        )}
        <button
          type="button"
          data-testid="coach-pick-part"
          onClick={onPick}
          disabled={picking}
          className="rounded bg-sys-blue px-3 py-1.5 text-[14px] font-medium text-white hover:bg-sys-blue/90 disabled:opacity-50"
        >
          {picking
            ? "Listening and picking. This can take a minute."
            : "Let the AI pick the best part"}
        </button>
        <div className="mt-2 text-[13px] text-coach-mute">
          It keeps {min} to {max} seconds. You see it before anything is cut.
        </div>
        {error !== null && (
          <div className="mt-2 text-[13px] text-coach-bad">{error}</div>
        )}
      </div>
    );
  }

  return (
    <div data-testid="coach-best-part">
      <PickCard
        pick={answer}
        frames={frames}
        videoSeconds={videoSeconds}
        min={min}
        max={max}
        videoChanged={project ? clipsKey(project) !== snapshot : false}
      />
      <div className="mt-3 flex flex-wrap gap-2.5 items-start">
        <div className="flex-1">
          <FixConfirm
            summary="Cut the video down to these pieces?"
            onYes={onYes}
            doneText="Done. Press Undo to take it back, then press Measure again."
            onCancel={() => setAnswer(null)}
            buttonLabel="Use these pieces"
          />
        </div>
        <button
          type="button"
          onClick={() => useEditor.getState().seek(answer.pieces[0].start)}
          className="rounded border border-white/25 bg-coach-raise px-3 py-1.5 text-[14px] font-medium text-white hover:bg-coach-raise/90"
        >
          Show the start
        </button>
      </div>
    </div>
  );
}
