"use client";

import type { PlanRow } from "@/lib/multiclip/plan";

export function PlanCard({ rows }: { rows: PlanRow[] }) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-zinc-100">
      <h3 className="text-sm font-semibold">Your tape plan</h3>
      {rows.map((row, i) => (
        <div
          key={i}
          className={`flex justify-between gap-3 text-sm ${i === 0 ? "mt-2" : "mt-1"}`}
        >
          <span className="shrink-0">{row.label}</span>
          <span className="min-w-0 text-right text-zinc-400">
            <span className="break-words">{row.value}</span>
            {row.note ? <span className="text-zinc-500"> — {row.note}</span> : null}
          </span>
        </div>
      ))}
    </div>
  );
}

export function AdviceCards({ fixes, tips }: { fixes: string[]; tips: string[] }) {
  return (
    <>
      <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-zinc-100">
        <h3 className="text-sm font-semibold">Fix before you export</h3>
        {fixes.length === 0 ? (
          <p className="mt-2 text-sm text-zinc-400">Nothing to fix.</p>
        ) : (
          <>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-zinc-300">
              {fixes.map((f, i) => (
                <li key={i}>{f}</li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-zinc-500">
              These are for when the tape is made. Making it here is not built yet.
            </p>
          </>
        )}
      </div>
      {tips.length > 0 && (
        <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-zinc-100">
          <h3 className="text-sm font-semibold">Next show</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-zinc-300">
            {tips.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
