import type { VideoProject } from "@/lib/models/project";

/** Where the video starts now: the first clip's asset id and its inPoint to 2 decimals. */
export function openingKey(project: VideoProject): string {
  const first = project.clips[0];
  if (!first) return "";
  return `${first.assetId}:${first.inPoint.toFixed(2)}`;
}

export function openingChosen(before: VideoProject, after: VideoProject, changes: { type: string }[]): boolean {
  const relevantTypes = ["cut_start", "fit_length", "keep_laughs", "open_with_laugh"];
  const hasRelevantChange = changes.some((c) => relevantTypes.includes(c.type));
  if (!hasRelevantChange) return false;
  return openingKey(before) !== openingKey(after);
}

/** True when the playhead is past the line's start by more than 0.3s. */
export function cutsPromise(seconds: number, line: { start: number } | null): boolean {
  return line !== null && seconds > line.start + 0.3;
}

/** The first time written m:ss or m:ss.s in the text, in seconds, else null. */
export function fixTargetTime(text: string): number | null {
  const m = text.match(/(\d+):(\d{2})(?:\.(\d+))?/);
  if (!m) return null;
  const minutes = parseInt(m[1], 10);
  const seconds = parseInt(m[2], 10);
  const frac = m[3] ? parseFloat(`0.${m[3]}`) : 0;
  return minutes * 60 + seconds + frac;
}

/** The coach facts about the promise and the chosen opening. */
export function promiseFacts(promise: string | undefined, openingSet: boolean): string {
  const trimmed = (promise ?? "").trim();
  if (!trimmed && !openingSet) return "";
  const parts: string[] = [];
  if (trimmed) {
    parts.push(
      `The reel's promise (what it is about): "${trimmed}". Every suggestion, title and banner must serve this promise. Never suggest cutting away, skipping past or replacing the line that says it, and do not switch the reel to a different joke.`,
    );
  }
  if (openingSet) {
    parts.push("The opening has been chosen. Do not suggest trimming, cutting or moving the start of the video.");
  }
  return "\n" + parts.join("\n");
}
