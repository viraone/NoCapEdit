"use client";

import { useEditor } from "@/store/editorStore";
import { setRunFade, runHasFade } from "@/lib/edit/clipRun";

export function RunMenuItems(props: { run: string[]; onDone: () => void }) {
  const project = useEditor((s) => s.project);
  const clips = project?.clips ?? [];
  const N = props.run.filter((id) => clips.some((c) => c.id === id)).length;
  const hasFade = runHasFade(clips, props.run);

  const handleFade = (type: "fade" | "fadeblack" | "none") => {
    useEditor.getState().update((p) => setRunFade(p.clips, props.run, type), { history: true, ripple: true });
    props.onDone();
  };

  return (
    <div className="flex flex-col gap-1 p-1">
      <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-white/50">
        {N} clips selected
      </div>
      <button
        type="button"
        data-testid="run-dissolve"
        onClick={() => handleFade("fade")}
        className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-white/10 disabled:opacity-40 disabled:hover:bg-transparent"
      >
        Dissolve
        <span className="text-[11px] text-white/50">pictures blend</span>
      </button>
      <button
        type="button"
        data-testid="run-fadeblack"
        onClick={() => handleFade("fadeblack")}
        className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-white/10 disabled:opacity-40 disabled:hover:bg-transparent"
      >
        Fade
        <span className="text-[11px] text-white/50">through black</span>
      </button>
      <button
        type="button"
        data-testid="run-nofade"
        onClick={() => handleFade("none")}
        disabled={!hasFade}
        className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-white/10 disabled:opacity-40 disabled:hover:bg-transparent"
      >
        Remove the fade
      </button>
      <div className="px-3 py-1 text-[11px] text-white/50">
        Each join makes the video half a second shorter.
      </div>
    </div>
  );
}
