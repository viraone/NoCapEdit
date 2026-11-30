"use client";

import { MAX_EXTRA_TIMES } from "@/lib/schedule/extraTimes";
import { fromLocalInput, toLocalInput } from "@/lib/schedule/scheduleForm";

export function ExtraTimes({ base, values, onChange }: { base: string; values: string[]; onChange: (v: string[]) => void }) {
  const add = () => {
    const last = values.length ? fromLocalInput(values[values.length - 1]) : fromLocalInput(base);
    const start = last ?? Date.now();
    const next = new Date(start);
    next.setDate(next.getDate() + 1);
    onChange([...values, toLocalInput(next.getTime())]);
  };

  const set = (i: number, v: string) => onChange(values.map((x, j) => (j === i ? v : x)));
  const remove = (i: number) => onChange(values.filter((_, j) => j !== i));

  return (
    <div className="min-w-0 space-y-2 rounded-2xl border border-white/10 bg-white/[0.035] p-3">
      <span className="block text-[13px] font-semibold text-white">Post it again</span>
      <p className="text-[12px] text-white/55">The same Story at more times, for example the day before and the day of. Each is its own entry in the list.</p>
      {values.map((v, i) => (
        <div key={i} className="flex items-center gap-2">
          <input
            type="datetime-local"
            data-extra-time
            value={v}
            onChange={(e) => set(i, e.target.value)}
            className="min-w-0 flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[13px] text-white"
          />
          <button type="button" data-extra-remove onClick={() => remove(i)} className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[13px] text-white/70">
            Remove
          </button>
        </div>
      ))}
      {values.length < MAX_EXTRA_TIMES && (
        <button type="button" data-extra-add onClick={add} className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[13px] text-white/70">
          + Add another time
        </button>
      )}
    </div>
  );
}
