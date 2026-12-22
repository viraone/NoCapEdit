"use client";
import { useState } from "react";
import { useSentenceOffer, redoWholeSentences } from "@/lib/chat/sentenceOffer";
import type { PlanStep } from "@/lib/chat/wholeEdit";
import type { RunWholeEditOpts } from "@/lib/chat/runWholeEdit";

export function SentenceOfferBox(props: {
  projectId: string;
  messageId: number;
  steps: readonly PlanStep[];
  refusedUpfront?: readonly string[];
  planOpts?: RunWholeEditOpts["planOpts"];
}) {
  const offer = useSentenceOffer((s) => s.offers[props.messageId]);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!offer) return null;

  const seconds = Math.round(offer.parts.reduce((sum, p) => sum + (p.to - p.from), 0));

  const handleWhole = async () => {
    setError(null);
    setRunning(true);
    setProgress("");
    try {
      const err = await redoWholeSentences({
        projectId: props.projectId,
        messageId: props.messageId,
        steps: props.steps,
        refusedUpfront: props.refusedUpfront,
        planOpts: props.planOpts,
        onProgress: (t) => setProgress(t),
      });
      setError(err);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setRunning(false);
    }
  };

  const handleKeep = () => {
    useSentenceOffer.getState().clear(props.messageId);
  };

  return (
    <div
      data-chat-sentence-offer
      className="mt-2 rounded-lg border border-white/10 bg-white/5 p-2 space-y-1.5"
    >
      <p className="text-[12px] font-semibold text-white">
        {offer.notes.length === 1
          ? "One part is cut in the middle of a sentence"
          : "Some parts are cut in the middle of a sentence"}
      </p>
      <ul className="space-y-0.5 text-[12px] text-white/70">
        {offer.notes.map((note, i) => (
          <li key={i}>{note}</li>
        ))}
      </ul>
      {offer.changed && (
        <p className="text-[12px] text-white/50" data-chat-sentence-length>
          I kept the times you gave. Use whole sentences moves only those starts and ends, which
          makes the kept parts about {seconds} seconds in all. One Undo still takes it all back.
        </p>
      )}
      <div className="flex flex-wrap gap-2 pt-0.5">
        {offer.changed && (
          <button
            type="button"
            data-chat-whole-sentences
            disabled={running}
            onClick={handleWhole}
            className="min-h-[32px] rounded-md bg-sys-blue px-3 text-[12px] font-medium text-white disabled:opacity-50"
          >
            {running ? "Working…" : "Use whole sentences"}
          </button>
        )}
        <button
          type="button"
          data-chat-keep-times
          disabled={running}
          onClick={handleKeep}
          className="min-h-[32px] rounded-md border border-white/15 px-3 text-[12px] text-white/85 hover:bg-white/10 disabled:opacity-50"
        >
          {offer.changed ? "Keep my times" : "OK"}
        </button>
      </div>
      {running && progress !== "" && (
        <p className="text-[12px] text-white/50">{progress}</p>
      )}
      {error && (
        <p data-chat-sentence-error className="text-[12px] text-sys-red">
          {error}
        </p>
      )}
    </div>
  );
}
