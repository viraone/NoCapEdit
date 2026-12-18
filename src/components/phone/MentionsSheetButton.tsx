"use client";

import { useState } from "react";
import { Contact } from "lucide-react";
import { lineupBridge, handlesNote } from "@/lib/phone/lineup";

export function MentionsSheetButton({ onFill }: { onFill: (handles: string[]) => void }) {
  const bridge = lineupBridge();
  const [waiting, setWaiting] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!bridge) return null;

  const fill = async () => {
    setNote(null);
    setError(null);
    setWaiting(true);
    try {
      const reply = await bridge.handles();
      if (reply.ok) {
        onFill(reply.handles);
        setNote(handlesNote(reply));
      } else {
        setError(reply.reason);
      }
    } catch {
      setError("The sheet could not be read.");
    } finally {
      setWaiting(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void fill()}
        disabled={waiting}
        className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-[12px] font-bold text-white transition enabled:hover:bg-white/15 disabled:opacity-45"
        data-mentions-sheet
      >
        <Contact size={13} />
        {waiting ? "Reading the sheet" : "Comedian Contact Sheet"}
      </button>
      {note && <p className="rf-read-note" data-mentions-note>{note}</p>}
      {error && <p className="rf-read-note rf-error">{error}</p>}
    </>
  );
}
