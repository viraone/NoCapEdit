"use client";

import { useState } from "react";
import { useCoach } from "@/lib/coach/coachStore";
import { measureAgain } from "@/lib/coach/measureWindow";

type Step = "idle" | "asking" | "running" | "done";

export function FixConfirm(props: {
  summary: string;
  onYes: () => string | null | Promise<string | null>;
  children?: React.ReactNode;
  buttonLabel?: string;
  progress?: string | null;
  onCancel?: () => void;
  doneText?: string;
  yesDisabled?: boolean;
  undone?: boolean;
}) {
  const [step, setStep] = useState<Step>("idle");
  const [error, setError] = useState<string | null>(null);
  const shown = step === "done" && props.undone ? "idle" : step;

  const handleYes = async () => {
    const result = props.onYes();
    if (typeof result === "string") {
      setError(result);
    } else if (result === null) {
      setError(null);
      setStep("done");
    } else {
      setStep("running");
      try {
        const awaited = await Promise.resolve(result);
        if (typeof awaited === "string") {
          setError(awaited);
          setStep("asking");
        } else {
          setError(null);
          setStep("done");
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        setStep("asking");
      }
    }
  };

  const handleNo = () => {
    setStep("idle");
    setError(null);
  };

  const status = useCoach((s) => s.status);
  const isChecking = status === "measuring" || status === "asking";

  if (shown === "done") {
    return (
      <div data-fix-done className="text-[13px] text-coach-good">
        <div>{props.doneText ?? "Done. Press Undo to take it back, then press Measure again to check the new result."}</div>
        <div className="mt-2 flex justify-end">
          <button
            type="button"
            data-fix-measure
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => measureAgain()}
            disabled={isChecking}
            className="rounded bg-sys-blue px-2 py-1 text-[12px] font-medium text-white hover:bg-sys-blue/90 disabled:opacity-40 disabled:cursor-default"
          >
            Measure again
          </button>
        </div>
      </div>
    );
  }

  if (step === "running") {
    return (
      <div className="rounded-[10px] border border-coach-line px-3 py-2.5 mt-2">
        <div data-fix-running className="text-[14px] text-white">
          {props.progress ?? "Working…"}
        </div>
        {props.onCancel && (
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              data-fix-cancel
              onClick={props.onCancel}
              className="rounded bg-coach-raise px-3 py-1.5 text-[14px] font-medium text-white hover:bg-coach-raise/90"
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    );
  }

  if (shown === "asking") {
    return (
      <div className="rounded-[10px] border border-coach-line px-3 py-2.5 mt-2">
        {props.children}
        <div data-fix-summary className="text-[14px] text-white">{props.summary}</div>
        <div className="text-[14px] text-white font-medium">
          Did you want to make this change?
        </div>
        <div className="mt-2 flex gap-2">
          <button
            type="button"
            data-fix-yes
            onClick={handleYes}
            disabled={props.yesDisabled}
            className="rounded bg-sys-blue px-3 py-1.5 text-[14px] font-medium text-white hover:bg-sys-blue/90 disabled:opacity-40 disabled:cursor-default"
          >
            Yes, make this change
          </button>
          <button
            type="button"
            data-fix-no
            onClick={handleNo}
            className="rounded bg-coach-raise px-3 py-1.5 text-[14px] font-medium text-white hover:bg-coach-raise/90"
          >
            No
          </button>
        </div>
        {error !== null && (
          <div className="mt-2 text-[13px] text-coach-bad">{error}</div>
        )}
      </div>
    );
  }

  return (
    <button
      type="button"
      data-fix-start
      onClick={() => setStep("asking")}
      className="rounded bg-sys-blue px-3 py-1.5 text-[14px] font-medium text-white hover:bg-sys-blue/90"
    >
      {props.buttonLabel ?? "Fix it"}
    </button>
  );
}
