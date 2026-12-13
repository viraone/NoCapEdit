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
  const [frames, setFrames] = useState<Record<number, string>>({});

  const kind = useCoach((s) => s.watched?.kind);
  const about = useCoach((s) => s.watched?.about) ?? "";
  const { min, max } = lengthRange(kind);
  const assetUrls = useEditor((s) => s.assetUrls);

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
      ok = keepPieces(draft, answer!.pieces);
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

  const totalSec = Math.round(answer.pieces.reduce((sum, p) => sum + (p.end - p.start), 0));
  const pieceCount = answer.pieces.length;
  const heading = `Keep ${pieceCount} ${pieceCount === 1 ? "piece" : "pieces"} (${totalSec} s)`;

  return (
    <div data-testid="coach-best-part">
      <div className="text-[13px] text-white">
        {heading}
      </div>
      {answer.pieces.map((p, i) => {
        const timeStr = `${fmt(p.start)} to ${fmt(p.end)}`;
        const rawWords = p.words || "";
        const displayWords = rawWords.length > 90 ? rawWords.slice(0, 90) + "…" : rawWords;
        const frame = frames[p.start];
        return (
          <div key={i} data-testid="coach-piece" className="mt-2 flex items-start gap-2">
            <div className="w-[36px] h-[48px] rounded overflow-hidden bg-coach-raise flex-shrink-0">
              {frame && <img src={frame} alt="" className="w-full h-full object-cover" />}
            </div>
            <div className="flex-1">
              <div className="text-[13px] text-white">{timeStr}</div>
              <div className="mt-1 text-[13px] text-coach-mute">
                &ldquo;{displayWords}&rdquo;
              </div>
            </div>
          </div>
        );
      })}
      <div className="mt-1 text-[13px] text-coach-mute">{answer.why}</div>
      <div className="mt-1 text-[13px] text-coach-mute" data-testid="coach-pick-rule">{PICK_RULE_NOTE}</div>
      {answer.checks.map((c, i) => {
        let label = "";
        let cls = "text-coach-mute";
        if (c.state === "pass") label = "Passed";
        else if (c.state === "check") { label = "To check"; cls = "text-coach-warn"; }
        else if (c.state === "fail") { label = "Not met"; cls = "text-coach-warn"; }
        else if (c.state === "notChecked") label = "Not checked";
        
        return (
          <div key={i} data-testid="coach-check" className={`mt-1 text-[13px] ${cls}`}>
            {label}: {c.label}{c.note ? ` (${c.note})` : ""}
          </div>
        );
      })}
      <button
        type="button"
        onClick={() => useEditor.getState().seek(answer.pieces[0].start)}
        className="mt-2 rounded bg-coach-raise px-3 py-1.5 text-[14px] font-medium text-white hover:bg-coach-raise/90"
      >
        Show me where it starts
      </button>
      <FixConfirm
        summary="Cut the video down to these pieces?"
        onYes={onYes}
        doneText="Done. Press Undo to take it back, then press Measure again."
        onCancel={() => setAnswer(null)}
        buttonLabel="Use these pieces"
      />
    </div>
  );
}
