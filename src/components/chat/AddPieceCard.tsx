"use client";
import { useEffect, useRef } from "react";
import type { AddPlan } from "@/lib/coach/addPlan";
import { useAddPiece } from "@/components/chat/useAddPiece";

export function AddPieceCard(props: {
  plan: Extract<AddPlan, { ok: true }>;
  snapshot: string;
  onClose: () => void;
  onAsk: () => void;
  auto?: "preview" | "add";
}) {
  const { plan } = props;
  const a = useAddPiece(plan, props.snapshot);
  const didAuto = useRef(false);

  useEffect(() => {
    if (didAuto.current) return;
    if (a.phase === "ready" && a.segments !== null) {
      didAuto.current = true;
      if (props.auto === "preview") a.preview();
      else if (props.auto === "add") a.add();
    }
  }, [a.phase, a.segments, props.auto, a]);

  const totalSec = Math.floor(plan.at);
  const m = Math.floor(totalSec / 60);
  const ss = String(totalSec % 60).padStart(2, "0");

  const heading = `Add ${Math.round(a.seconds)} s at ${m}:${ss}${
    plan.after ? `, after “${plan.after}”` : ""
  }`;

  return (
    <div className="mt-2 rounded-lg border border-sys-gray4 bg-sys-gray5 p-2" data-testid="coach-add-card">
      <p className="text-[12px] font-semibold text-white">{heading}</p>
      <p className="text-[12px] text-label-1">
        {plan.text ? `“${plan.text}”` : "No words in this piece."}
      </p>
      {plan.price && (
        <p className="text-[12px] text-amber-500">This piece says a price.</p>
      )}
      {plan.missing.length > 0 && (
        <p className="text-[11px] text-label-3">
          Not in your video, left out: {plan.missing.map((w) => `“${w}”`).join(", ")}
        </p>
      )}
      {a.segments === null && (
        <p className="text-[11px] text-label-3">Getting the picture ready…</p>
      )}
      {a.segments !== null && !a.framed && a.phase !== "added" && (
        <p className="text-[11px] text-label-3">
          I could not check where the product is. Look at the picture after adding.
        </p>
      )}
      {a.note && (
        <p data-testid="coach-add-status" className="text-[11px] text-label-2">{a.note}</p>
      )}
      <div className="mt-2 flex items-center gap-2">
        {a.phase === "ready" && (
          <>
            <button
              type="button"
              data-testid="coach-add-preview"
              onClick={a.preview}
              disabled={a.segments === null}
              className="rounded bg-sys-gray4 px-2 py-1 text-[12px] font-medium text-label-1 hover:bg-sys-gray4/80"
            >
              Preview whole video
            </button>
            <button
              type="button"
              data-testid="coach-add-use"
              onClick={a.add}
              disabled={a.segments === null}
              className="rounded bg-sys-blue px-2 py-1 text-[12px] font-medium text-white hover:bg-sys-blue/90"
            >
              Add it
            </button>
            <button
              type="button"
              data-testid="coach-add-cancel"
              onClick={props.onClose}
              className="rounded bg-sys-gray4 px-2 py-1 text-[12px] font-medium text-label-1 hover:bg-sys-gray4/80"
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="coach-add-ask"
              onClick={props.onAsk}
              className="text-[11px] text-label-3 underline"
            >
              Ask the coach instead
            </button>
          </>
        )}
        {a.phase === "previewing" && (
          <>
            <button
              type="button"
              data-testid="coach-add-preview"
              onClick={a.stopPreview}
              className="rounded bg-sys-gray4 px-2 py-1 text-[12px] font-medium text-label-1 hover:bg-sys-gray4/80"
            >
              Stop
            </button>
            <span className="text-[11px] text-label-3">Playing your whole reel with the new piece in…</span>
          </>
        )}
        {a.phase === "added" && (
          <>
            <button
              type="button"
              data-testid="coach-add-play"
              onClick={a.play}
              className="rounded bg-sys-gray4 px-2 py-1 text-[12px] font-medium text-label-1 hover:bg-sys-gray4/80"
            >
              Play it
            </button>
            <button
              type="button"
              data-testid="coach-add-done"
              onClick={props.onClose}
              className="rounded bg-sys-blue px-2 py-1 text-[12px] font-medium text-white hover:bg-sys-blue/90"
            >
              Done
            </button>
          </>
        )}
      </div>
    </div>
  );
}
