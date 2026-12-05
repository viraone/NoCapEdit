import type { CutMethod } from "@/lib/edit/quickCut";

export type ReelPart = "cut" | "import" | "follow" | "finish";

export interface ReelTime {
  title: string;
  ms: number;
  parts: Partial<Record<ReelPart, number>>;
  method: CutMethod | null;
}

export type RunEnd = "done" | "cancelled" | "failed";

export interface RunTime {
  projectId: string;
  at: number;
  totalMs: number;
  steps: { name: string; ms: number }[];
  reels: ReelTime[];
  cores: number | null;
  hidden: boolean;
  ended: RunEnd;
}

export interface ReelTimer {
  part<T>(name: ReelPart, work: () => Promise<T>): Promise<T>;
  method(m: CutMethod): void;
  done(): void;
}

export interface RunTimer {
  step<T>(name: string, work: () => Promise<T>): Promise<T>;
  reel(title: string): ReelTimer;
  sawHidden(): void;
  finish(ended: RunEnd): RunTime;
}

export function createRunTimer(o: {
  projectId: string;
  cores: number | null;
  now?: () => number;
  wall?: () => number;
}): RunTimer {
  const now = o.now ?? (typeof performance !== "undefined" ? () => performance.now() : () => Date.now());
  const wall = o.wall ?? (() => Date.now());

  const start = now();
  const at = wall();

  const stepOrder: string[] = [];
  const stepMs: Record<string, number> = {};

  const reels: ReelTime[] = [];
  const openReels: {
    title: string;
    start: number;
    parts: Partial<Record<ReelPart, number>>;
    method: CutMethod | null;
    done: boolean;
  }[] = [];

  let hidden = false;

  function step<T>(name: string, work: () => Promise<T>): Promise<T> {
    const t0 = now();
    return work().then(
      (v) => {
        recordStep(name, now() - t0);
        return v;
      },
      (e) => {
        recordStep(name, now() - t0);
        throw e;
      },
    );
  }

  function recordStep(name: string, ms: number): void {
    if (!(name in stepMs)) {
      stepMs[name] = 0;
      stepOrder.push(name);
    }
    stepMs[name] += ms;
  }

  function reel(title: string): ReelTimer {
    const entry = {
      title,
      start: now(),
      parts: {} as Partial<Record<ReelPart, number>>,
      method: null as CutMethod | null,
      done: false,
    };
    openReels.push(entry);

    function part<T>(name: ReelPart, work: () => Promise<T>): Promise<T> {
      const t0 = now();
      return work().then(
        (v) => {
          recordPart(name, now() - t0);
          return v;
        },
        (e) => {
          recordPart(name, now() - t0);
          throw e;
        },
      );
    }

    function recordPart(name: ReelPart, ms: number): void {
      entry.parts[name] = (entry.parts[name] ?? 0) + ms;
    }

    function method(m: CutMethod): void {
      entry.method = m;
    }

    function done(): void {
      if (entry.done) return;
      entry.done = true;
      reels.push({
        title: entry.title,
        ms: now() - entry.start,
        parts: entry.parts,
        method: entry.method,
      });
    }

    return { part, method, done };
  }

  function sawHidden(): void {
    hidden = true;
  }

  function finish(ended: RunEnd): RunTime {
    const totalMs = now() - start;
    const steps = stepOrder.map((name) => ({ name, ms: stepMs[name] }));
    return {
      projectId: o.projectId,
      at,
      totalMs,
      steps,
      reels,
      cores: o.cores,
      hidden,
      ended,
    };
  }

  return { step, reel, sawHidden, finish };
}

export function durationText(ms: number): string {
  if (ms < 10000) {
    const tenths = Math.round(ms / 100);
    return `${(tenths / 10).toFixed(1)} s`;
  }
  const totalSeconds = Math.round(ms / 1000);
  if (totalSeconds < 60) {
    return `${totalSeconds} s`;
  }
  if (totalSeconds < 3600) {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes} min ${seconds} s`;
  }
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  return `${hours} h ${minutes} min`;
}

export function runSummary(run: RunTime): string {
  const count = run.reels.length;
  let text: string;
  if (count === 0) {
    text = `No reels, ${durationText(run.totalMs)}`;
  } else if (count === 1) {
    text = `1 reel in ${durationText(run.totalMs)}`;
  } else {
    const each = durationText(run.totalMs / count);
    text = `${count} reels in ${durationText(run.totalMs)}, about ${each} each`;
  }
  if (run.ended === "cancelled") text += " (cancelled)";
  else if (run.ended === "failed") text += " (stopped by an error)";
  return text;
}

const PART_ORDER: ReelPart[] = ["cut", "import", "follow", "finish"];
const PART_LABELS: Record<ReelPart, string> = {
  cut: "cut",
  import: "import",
  follow: "face following",
  finish: "finish",
};

export function runDetails(run: RunTime): string {
  const lines: string[] = [];
  lines.push(`${new Date(run.at).toISOString()} ${runSummary(run)}`);

  if (run.steps.length > 0) {
    const steps = run.steps.map((s) => `${s.name} ${durationText(s.ms)}`).join(" · ");
    lines.push(`Steps: ${steps}`);
  }

  const coresText = run.cores === null ? "processor cores unknown" : `${run.cores} processor cores`;
  const tabText = run.hidden ? "tab was hidden for part of the run" : "tab stayed visible";
  lines.push(`Computer: ${coresText} · ${tabText}`);

  run.reels.forEach((reel, i) => {
    const parts: string[] = [];
    for (const p of PART_ORDER) {
      const v = reel.parts[p];
      if (v === undefined) continue;
      let label = `${PART_LABELS[p]} ${durationText(v)}`;
      if (p === "cut" && reel.method !== null) {
        label += ` ${reel.method}`;
      }
      parts.push(label);
    }
    const partsText = parts.length > 0 ? ` (${parts.join(", ")})` : "";
    lines.push(`${i + 1}. ${reel.title}: ${durationText(reel.ms)}${partsText}`);
  });

  return lines.join("\n");
}

export interface RunStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const RUNS_KEY = "reelflow.reelRuns";
const MAX_RUNS = 5;

function isValidRun(v: unknown): v is RunTime {
  if (!v || typeof v !== "object") return false;
  const r = v as Record<string, unknown>;
  if (typeof r.projectId !== "string") return false;
  if (typeof r.totalMs !== "number") return false;
  if (!Array.isArray(r.steps)) return false;
  if (!Array.isArray(r.reels)) return false;
  return true;
}

export function loadRuns(store: RunStore): RunTime[] {
  try {
    const raw = store.getItem(RUNS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidRun);
  } catch {
    return [];
  }
}

export function saveRun(store: RunStore, run: RunTime): RunTime[] {
  const existing = loadRuns(store);
  const next = [run, ...existing].slice(0, MAX_RUNS);
  try {
    store.setItem(RUNS_KEY, JSON.stringify(next));
  } catch {
    // never throws
  }
  return next;
}
