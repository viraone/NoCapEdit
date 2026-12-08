"use client";

import type { PictureResult } from "@/lib/multiclip/readPicture";
import { assignJobs, type PictureJob } from "@/lib/multiclip/pictureReport";

const LABELS: Record<PictureJob, string> = {
  main: "MAIN",
  close: "CLOSE-UP",
  crop: "CROP IN",
  wide: "WIDE",
  backup: "BACKUP",
  room: "ROOM",
};

export function PictureCard({ results, names }: { results: PictureResult[]; names: Record<string, string> }) {
  if (results.length === 0) return null;

  const angles = assignJobs(results.map((r) => r.picture));
  const byId = new Map(results.map((r) => [r.picture.id, r]));

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-zinc-100">
      <h3 className="mb-3 text-sm font-semibold text-zinc-200">Picture</h3>
      <p className="mb-3 text-xs text-zinc-500">A job for each angle, not a score.</p>
      <div className="space-y-3">
        {angles.map((angle) => {
          const result = byId.get(angle.id);
          const name = names[angle.id] ?? angle.id;
          return (
            <div key={angle.id} className="flex items-center gap-3">
              {result && result.face ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={result.face} alt={`You in ${name}`} className="h-16 w-16 rounded" />
                </>
              ) : (
                <div className="h-16 w-16 rounded bg-zinc-700" />
              )}
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded px-2 py-0.5 text-xs ${
                      angle.job === "main" ? "bg-blue-600 text-white" : "bg-gray-600 text-gray-300"
                    }`}
                  >
                    {LABELS[angle.job]}
                  </span>
                  <span className="text-sm text-zinc-200">{name}</span>
                </div>
                <p className="mt-1 text-sm text-zinc-400">{angle.why}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
