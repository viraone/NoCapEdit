"use client";

import { useCallback, useEffect, useState } from "react";
import {
  createRunTimer,
  loadRuns,
  saveRun,
  type RunEnd,
  type RunTime,
  type RunTimer,
} from "@/lib/edit/runTimes";

export interface ActiveRun {
  timer: RunTimer;
  end(ended: RunEnd): void;
}

export function useRunTimes(): { runs: RunTime[]; begin(projectId: string): ActiveRun } {
  const [runs, setRuns] = useState<RunTime[]>([]);

  useEffect(() => {
    const id = setTimeout(() => {
      try {
        setRuns(loadRuns(window.localStorage));
      } catch {
        // ignore
      }
    }, 0);
    return () => clearTimeout(id);
  }, []);

  const begin = useCallback((projectId: string): ActiveRun => {
    const timer = createRunTimer({
      projectId,
      cores: navigator.hardwareConcurrency ?? null,
    });

    let ended = false;

    const onVisibilityChange = () => {
      if (document.hidden) {
        timer.sawHidden();
      }
    };

    if (document.hidden) {
      timer.sawHidden();
    }

    document.addEventListener("visibilitychange", onVisibilityChange);

    const end = (endedValue: RunEnd) => {
      if (ended) return;
      ended = true;

      document.removeEventListener("visibilitychange", onVisibilityChange);

      const run = timer.finish(endedValue);

      try {
        const next = saveRun(window.localStorage, run);
        setRuns(next);
      } catch {
        setRuns((prev) => [run, ...prev].slice(0, 5));
      }
    };

    return { timer, end };
  }, []);

  return { runs, begin };
}
