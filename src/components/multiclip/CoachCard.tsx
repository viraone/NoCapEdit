"use client";

import { loadKey } from "@/lib/ai/userKey";
import { companyById } from "@/lib/ai/keyProviders";
import { useMultiClip } from "@/lib/multiclip/store";
import type { PlanInput } from "@/lib/multiclip/plan";

export function CoachCard({ input }: { input: PlanInput }) {
  const { coach, coachBusy, coachError, askCoach } = useMultiClip();

  const saved = loadKey();
  const name = saved ? companyById(saved.company)?.name : undefined;
  const displayName = name ?? "your AI";

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-zinc-100">
      <h3 className="text-sm font-semibold">Coach</h3>
      {!coach ? (
        <>
          <button
            onClick={() => askCoach(input)}
            disabled={coachBusy}
            className="mt-3 rounded bg-blue-600 px-3 py-1 text-sm text-white hover:bg-blue-500 disabled:opacity-50"
          >
            {coachBusy ? "Asking..." : "Ask the coach"}
          </button>
          {coachError && (
            <p className="mt-2 text-sm text-amber-400">{coachError}</p>
          )}
          <p className="mt-2 text-xs text-zinc-500">
            Sends the measurements to {displayName} with your key, and one small picture from each clip if you allow it (people in the room can be in them). Never your videos, sound or file names.
          </p>
        </>
      ) : (
        <>
          <p className="mt-2 whitespace-pre-line text-sm text-zinc-300">{coach.text}</p>
          <p className="mt-2 text-xs text-zinc-500">
            {coach.pictures > 0
              ? `Sent to ${coach.company} with your key: the measurements and ${coach.pictures} small pictures.`
              : `Sent to ${coach.company} with your key: the measurements only, no pictures.`}
            {" "}Not sent: your videos, your sound or your file names.
          </p>
        </>
      )}
    </div>
  );
}
