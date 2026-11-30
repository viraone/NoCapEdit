"use client";

import { useState } from "react";
import { USUAL_KEY, parseUsual, usualSummary, type Usual } from "@/lib/schedule/usual";

function readSaved(): Usual | null {
  if (typeof window === "undefined") return null;
  try {
    return parseUsual(window.localStorage.getItem(USUAL_KEY));
  } catch {
    return null;
  }
}

export function UsualBar({ current, onUse }: { current: Usual; onUse: (u: Usual) => void }) {
  const [saved, setSaved] = useState<Usual | null>(() => readSaved());
  const [confirming, setConfirming] = useState(false);
  const [status, setStatus] = useState<"idle" | "saved" | "error">("idle");

  const save = () => {
    if (saved && !confirming) {
      setConfirming(true);
      return;
    }
    setConfirming(false);
    try {
      window.localStorage.setItem(USUAL_KEY, JSON.stringify(current));
      setSaved(current);
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  };

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-3">
      <p className="text-[13px] font-semibold text-white">My usual</p>
      {saved ? (
        <>
          <p className="mt-1 text-[11px] text-white/40">{usualSummary(saved)}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              data-usual-use
              onClick={() => onUse(saved)}
              className="rounded-lg border border-white/10 px-3 py-1.5 text-[12px] text-white hover:bg-white/10"
            >
              Use my usual
            </button>
            <button
              type="button"
              data-usual-save
              onClick={save}
              className="rounded-lg border border-white/10 px-3 py-1.5 text-[12px] text-white hover:bg-white/10"
            >
              {confirming ? "Really replace?" : "Replace with these"}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="mt-1 text-[11px] text-white/40">
            Save the link, sticker words, mentions and Highlight you use every time.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              data-usual-save
              onClick={save}
              className="rounded-lg border border-white/10 px-3 py-1.5 text-[12px] text-white hover:bg-white/10"
            >
              Save these as my usual
            </button>
          </div>
        </>
      )}
      {status === "saved" && <p className="mt-1 text-[11px] text-white/40">Saved.</p>}
      {status === "error" && <p className="mt-1 text-[11px] text-white/40">Could not save it.</p>}
    </div>
  );
}
