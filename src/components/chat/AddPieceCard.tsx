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

  return (
    <div className="mt-2 rounded-lg border border-sys-gray4 bg-sys-gray5 p-2" data-testid="coach-add-card">
      {plan.price && (
        <p className="text-[12px] text-amber-500">This piece says a price.</p>
      )}
      {plan.missing.length > 0 && (
        <p className="text-[11px] text-label-3">
          Not in your video, left out: {plan.missing.map((w) => `“${w}”`).join(", ")}
        </p>
      )}
      {a.segments === null && (
        <div className="mt-2">
          <div
            role="status"
            data-testid="coach-add-waiting"
            className="flex items-center gap-2 text-[12px] text-label-1"
          >
            <svg
              className="h-4 w-4 animate-spin text-label-1"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
              />
            </svg>
            <span>
              {props.auto === "add"
                ? "Adding to your reel… "
                : props.auto === "preview"
                  ? "Getting the preview ready… "
                  : "Getting the picture ready… "}
              {a.step?.stage === "reading"
                ? `reading the picture ${Math.round(a.step.done * 100)}%`
                : a.step?.stage === "framing"
                  ? "framing the shot"
                  : ""}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-label-3">
            {props.auto
              ? "This can take up to a minute. It will carry on by itself."
              : "This can take up to a minute."}
          </p>
        </div>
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
        {a.phase === "ready" && !(props.auto && a.segments === null) && (
          <>
            <button
              type="button"
              data-testid="coach-add-preview"
              onClick={a.preview}
              disabled={a.segments === null}
              className="rounded bg-sys-gray4 px-2 py-1 text-[12px] font-medium text-label-1 hover:bg-sys-gray4/80 disabled:opacity-40 disabled:cursor-wait"
            >
              Preview whole video
            </button>
            <button
              type="button"
              data-testid="coach-add-use"
              onClick={a.add}
              disabled={a.segments === null}
              className="rounded bg-sys-blue px-2 py-1 text-[12px] font-medium text-white hover:bg-sys-blue/90 disabled:opacity-40 disabled:cursor-wait"
            >
              Add to my reel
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
      {(plan.missing.length > 0 || (a.phase === "ready" && a.segments === null)) && (
        <div className="mt-2">
          <button
            type="button"
            data-testid="coach-add-ask"
            onClick={props.onAsk}
            className="text-[11px] text-label-3 underline"
          >
            Ask the coach about this
          </button>
        </div>
      )}
    </div>
  );
}
