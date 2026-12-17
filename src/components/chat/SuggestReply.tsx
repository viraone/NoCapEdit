"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useEditor } from "@/store/editorStore";
import { AddPieceCard } from "@/components/chat/AddPieceCard";
import { ClipPicture } from "@/components/chat/ClipPicture";
import { ReelBar } from "@/components/chat/ReelBar";
import { planFor, alreadyIn } from "@/lib/coach/suggestItems";
import { sourceWords } from "@/lib/coach/pickMemory";
import { clipsKey } from "@/lib/coach/listenVideo";
import { layoutClips } from "@/lib/models/timeline";
import type { AddPlan } from "@/lib/coach/addPlan";
import { describeAdd, type AddLabel } from "@/lib/coach/addLabel";
import { useSuggest } from "@/components/chat/useSuggest";

function fmt(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

const NO_ITEMS: never[] = [];

export function SuggestReply(props: { onAsk: () => void }) {
  const state = useSuggest();
  const project = useEditor((s) => s.project);
  const assetUrls = useEditor((s) => s.assetUrls);
  const clips = project?.clips ?? [];
  const [open, setOpen] = useState<{ key: string; plan: Extract<AddPlan, { ok: true }>; snapshot: string; auto: "preview" | "add" } | null>(null);

  const items = state.phase === "ready" ? state.items : NO_ITEMS;
  const labels = useMemo(() => {
    const result: Record<string, { plan: Extract<AddPlan, { ok: true }>; label: AddLabel; pieces: { start: number; end: number }[] }> = {};
    if (!project) return result;
    const src = sourceWords(project);
    if (!src) return result;
    const pieces = layoutClips(project.clips).map((l) => ({
      start: l.start,
      end: l.end,
      inPoint: l.clip.inPoint,
      outPoint: l.clip.outPoint,
    }));
    for (const item of items) {
      if (alreadyIn(item, project.clips)) continue;
      const plan = planFor(item, pieces, src.words);
      if (plan.ok) {
        result[item.key] = { plan, label: describeAdd(plan, pieces, src.words), pieces };
      }
    }
    return result;
  }, [items, project]);

  const src = project ? sourceWords(project) : null;
  const url = src ? assetUrls[src.assetId] : undefined;

  const close = () => setOpen(null);
  const box = useRef<HTMLDivElement>(null);
  // The answer lands under a tall Improve section: bring its top into view when it starts and when it is ready.
  useEffect(() => {
    box.current?.scrollIntoView({ block: "start" });
  }, [state.phase]);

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
          {state.items.map((item, i) => {
            const entry = labels[item.key];
            return (
            <div key={item.key} className="mt-2">
              <p className="font-bold">{i + 1}. {item.title}</p>
              <p>{item.why}</p>
              {alreadyIn(item, clips) ? (
                <>
                  <p>{item.text ? `“${item.text}”` : "No words, picture only."}</p>
                  <p className="text-[11px] text-label-3">In your reel ✓</p>
                </>
              ) : entry ? (
                <>
                  <div className="mt-1 flex gap-2">
                    {url && <ClipPicture url={url} time={(item.start + item.end) / 2} />}
                    <div>
                      <p>{item.text ? `“${item.text}”` : "No words, picture only."}</p>
                      {entry.label.from && <p className="text-[11px] text-label-3">{entry.label.from}</p>}
                    </div>
                  </div>
                  <div className="mt-1 text-[12px] text-label-2">
                    <p>{entry.label.goes}</p>
                    <p>{entry.label.result}</p>
                  </div>
                  <div className="mt-1">
                    <ReelBar pieces={entry.pieces} at={entry.plan.at} seconds={entry.plan.end - entry.plan.start} />
                  </div>
                  {open?.key !== item.key && (
                    <div className="mt-2 flex gap-2">
                      <button
                        type="button"
                        data-testid="coach-suggest-preview"
                        onClick={() => setOpen({ key: item.key, plan: entry.plan, snapshot: clipsKey(project!), auto: "preview" })}
                        className="rounded bg-sys-gray4 px-2 py-1 text-[12px] font-medium text-label-1 hover:bg-sys-gray4/80"
                      >
                        Preview whole video
                      </button>
                      <button
                        type="button"
                        data-testid="coach-suggest-add"
                        onClick={() => setOpen({ key: item.key, plan: entry.plan, snapshot: clipsKey(project!), auto: "add" })}
                        className="rounded bg-sys-blue px-2 py-1 text-[12px] font-medium text-white hover:bg-sys-blue/90"
                      >
                        Add to my reel
                      </button>
                    </div>
                  )}
                </>
              ) : null}
              {open?.key === item.key && (
                <AddPieceCard key={open.key} plan={open.plan} snapshot={open.snapshot} onClose={close} onAsk={close} auto={open.auto} />
              )}
            </div>
            );
          })}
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
