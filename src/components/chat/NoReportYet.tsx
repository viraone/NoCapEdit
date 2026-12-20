"use client";

import { useCoach } from "@/lib/coach/coachStore";

export function NoReportYet() {
  return (
    <div
      data-no-report
      className="mt-2 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-coach-line bg-coach-bg px-3 py-3"
    >
      <span className="text-[13px] text-coach-mute">No Hook Report yet.</span>
      <button
        type="button"
        data-no-report-run
        className="rounded bg-sys-blue px-3 py-1.5 text-[13px] font-medium text-white hover:bg-sys-blue/90"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          void useCoach.getState().run();
        }}
      >
        Run report
      </button>
    </div>
  );
}
