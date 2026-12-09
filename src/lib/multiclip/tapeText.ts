import type { ShotSummary } from "./shotList";
import type { PictureJob } from "./pictureReport";

export function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  if (h > 0) return `${h}:${pad(m)}:${pad(s)}`;
  return `${m}:${pad(s)}`;
}

export function formatSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 MB";
  if (bytes < 1e6) return "<1 MB";
  if (bytes < 1000e6) return `${Math.round(bytes / 1e6)} MB`;
  return `${(bytes / 1e9).toFixed(1)} GB`;
}

const JOB_LABELS: Record<PictureJob, string> = {
  main: "main angle",
  close: "close-up",
  crop: "zoomed-in",
  wide: "wide shot",
  backup: "backup angle",
  room: "room shot",
};

const JOB_ORDER: PictureJob[] = ["main", "close", "crop", "wide", "backup", "room"];

export function describeShots(summary: ShotSummary): string {
  const parts: string[] = [];
  for (const job of JOB_ORDER) {
    const pct = summary.percent[job];
    if (pct === undefined || pct === 0) continue;
    parts.push(`${JOB_LABELS[job]} ${pct}%`);
  }
  if (parts.length === 0) return "No angles to show.";
  const switches =
    summary.switches === 0
      ? "no switches"
      : summary.switches === 1
        ? "1 switch"
        : `${summary.switches} switches`;
  return `${parts.join(", ")}. ${switches}`;
}

export function describeSound(
  words: string | null,
  laughs: string | null,
  mixLaughs: boolean,
  names: Record<string, string>
): string {
  if (!words) return "There is no usable sound.";
  const name = (id: string) => names[id] ?? id;
  if (mixLaughs && laughs) {
    return `Sound: ${name(words)} for the words, with ${name(laughs)} brought in under the laughs.`;
  }
  return `Sound: ${name(words)}.`;
}
