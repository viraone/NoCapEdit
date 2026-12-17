"use client";
import { useEffect, useRef, useState } from "react";
import { useEditor } from "@/store/editorStore";
import { AddPieceCard } from "@/components/chat/AddPieceCard";
import { planFor, alreadyIn, type Addition } from "@/lib/coach/suggestItems";
import { sourceWords } from "@/lib/coach/pickMemory";
import { clipsKey } from "@/lib/coach/listenVideo";
import { layoutClips } from "@/lib/models/timeline";
import type { AddPlan } from "@/lib/coach/addPlan";
import { useSuggest } from "@/components/chat/useSuggest";

function fmt(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function SuggestReply(props: { onAsk: () => void }) {
  const state = useSuggest();
  const clips = useEditor((s) => s.project?.clips ?? []);
  const [open, setOpen] = useState<{ key: string; plan: Extract<AddPlan, { ok: true }>; snapshot: string } | null>(null);

  const close = () => setOpen(null);
  const box = useRef<HTMLDivElement>(null);
  // The answer lands under a tall Improve section: bring its top into view when it starts and when it is ready.
  useEffect(() => {
    box.current?.scrollIntoView({ block: "start" });
  }, [state.phase]);

  const onAdd = (item: Addition) => {
    const project = useEditor.getState().project;
    const src = project ? sourceWords(project) : null;
    if (!project || !src) return;
    const pieces = layoutClips(project.clips).map((l) => ({
      start: l.start,
      end: l.end,
      inPoint: l.clip.inPoint,
      outPoint: l.clip.outPoint,
    }));
    setOpen({ key: item.key, plan: planFor(item, pieces, src.words), snapshot: clipsKey(project) });
  };

  return (
    <div ref={box} data-testid="coach-suggest" className="rounded-xl rounded-bl-sm bg-sys-gray4 px-3 py-2 text-label-1 select-text">
      {state.phase === "looking" && (
        <p>Looking through the rest of your video… {state.done} of {state.total}</p>
      )}
      {state.phase === "thinking" && <p>Thinking about what to add…</p>}
      {state.phase === "failed" && (
        <>
          <p>{state.why}</p>
          <button type="button" onClick={props.onAsk} className="text-[11px] text-label-3 underline">Ask the coach instead</button>
        </>
      )}
      {state.phase === "ready" && (
        <>
          <p>{state.items.length === 0 ? "I would not add anything from the rest of your video." : state.intro}</p>
          {state.items.map((item, i) => (
            <div key={item.key} className="mt-2">
              <p className="font-bold">{i + 1}. {item.title}</p>
              <p className="text-[11px] text-label-3">from {fmt(item.start)} to {fmt(item.end)} of your video</p>
              <p>{item.text ? `“${item.text}”` : "No words, picture only."}</p>
              <p>{item.why}</p>
              {alreadyIn(item, clips) ? (
                <p className="text-[11px] text-label-3">In your reel ✓</p>
              ) : (
                <button
                  type="button"
                  data-testid="coach-suggest-add"
                  onClick={() => onAdd(item)}
                  className="rounded bg-sys-blue px-2 py-1 text-[12px] font-medium text-white hover:bg-sys-blue/90"
                >
                  Add
                </button>
              )}
              {open?.key === item.key && (
                <AddPieceCard key={open.key} plan={open.plan} snapshot={open.snapshot} onClose={close} onAsk={close} />
              )}
            </div>
          ))}
          {state.words && (
            <div className="mt-2">
              <p>Words on screen in the first 3 seconds: “{state.words.text}”</p>
              <p>{state.words.why}</p>
              <p className="text-[11px] text-label-3">Add it in the Text tool.</p>
            </div>
          )}
          {state.fix.length > 0 && (
            <div className="mt-2">
              <p className="font-bold">Still to fix before you post</p>
              {state.fix.map((f, i) => (
                <p key={i}>{fmt(f.at)}  “{f.from}” should be “{f.to}”</p>
              ))}
            </div>
          )}
          {state.by && <p className="text-[11px] text-label-3">Answered by {state.by}</p>}
        </>
      )}
    </div>
  );
}
