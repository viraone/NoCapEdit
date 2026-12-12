"use client";

import { useState } from "react";
import { useCoach } from "@/lib/coach/coachStore";
import { lengthRange } from "@/lib/coach/watchVideo";
import { listenVideo, clipsKey } from "@/lib/coach/listenVideo";
import { askBestPart, type BestPart } from "@/lib/chat/chatBridge";
import { riskyWords } from "@/lib/coach/tiktokChecks";
import { useEditor } from "@/store/editorStore";
import { activeMoment } from "@/components/timeline/useActiveMoment";
import { keepRange } from "@/lib/coach/keepRange";
import { FixConfirm } from "@/components/chat/FixConfirm";
import { PICK_RULE_NOTE } from "@/lib/coach/auditRule";

function fmt(t: number): string {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function FixLength() {
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<BestPart | null>(null);
  const [snapshot, setSnapshot] = useState<string | null>(null);

  const kind = useCoach((s) => s.watched?.kind);
  const about = useCoach((s) => s.watched?.about) ?? "";
  const { min, max } = lengthRange(kind);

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
      setAnswer(res.reply);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setPicking(false);
    }
  }

  function onYes(): string | null {
    const s = useEditor.getState();
    if (activeMoment() !== null) return "Close the open moment first.";
    if (!s.project) return "Open a project first.";
    if (clipsKey(s.project) !== snapshot)
      return "The video changed. Press No, then pick again.";
    let ok = false;
    s.update((draft) => {
      ok = keepRange(draft, answer!.start, answer!.end);
    });
    if (ok) s.seek(0);
    return ok ? null : "That part could not be cut.";
  }

  if (!answer) {
    return (
      <div>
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

  const n = Math.round(answer.end - answer.start);
  const words =
    answer.words.length > 160 ? answer.words.slice(0, 160) + "…" : answer.words;
  const risky = riskyWords([answer.words]);

  return (
    <div data-testid="coach-best-part">
      <div className="text-[13px] text-white">
        Keep {fmt(answer.start)} to {fmt(answer.end)} ({n} s)
      </div>
      <div className="mt-1 text-[13px] text-coach-mute">
        &ldquo;{words}&rdquo;
      </div>
      <div className="mt-1 text-[13px] text-coach-mute">{answer.why}</div>
      <div className="mt-1 text-[13px] text-coach-mute" data-testid="coach-pick-rule">{PICK_RULE_NOTE}</div>
      {risky.length > 0 && (
        <div className="mt-1 text-[13px] text-coach-mute">
          Heads up: this part says {risky.map((w) => `“${w}”`).join("; ")}.
        </div>
      )}
      <button
        type="button"
        onClick={() => useEditor.getState().seek(answer.start)}
        className="mt-2 rounded bg-coach-raise px-3 py-1.5 text-[14px] font-medium text-white hover:bg-coach-raise/90"
      >
        Show me where it starts
      </button>
      <FixConfirm
        summary="Cut the video down to this part?"
        onYes={onYes}
        doneText="Done. Press Undo to take it back, then press Measure again."
        onCancel={() => setAnswer(null)}
        buttonLabel="Use this part"
      />
    </div>
  );
}
