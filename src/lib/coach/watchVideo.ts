export type VideoKind = "cat" | "review";

export type Ending = "verdict" | "result" | "downside" | "other";

export type SceneTag = "product_in_use" | "product_still" | "filter" | "cat" | "face" | "problem" | "words";

export interface Scene {
  time: number;
  shows: string;
  tags: SceneTag[];
}

export interface Watched {
  about: string;
  kind: VideoKind;
  scenes?: Scene[];
  ending?: Ending;
}

export function spreadTimes(duration: number, count = 14): number[] {
  if (duration <= 0) return [];
  if (duration < 2) return [0];
  const times = new Set<number>();
  for (let i = 0; i < count; i++) {
    const t = 0.5 + (i * (duration - 1)) / (count - 1);
    times.add(Math.round(t * 10) / 10);
  }
  return Array.from(times);
}

export function betweenTimes(duration: number, count = 14): number[] {
  if (duration < 60) return [];
  const t = spreadTimes(duration, count);
  const result: number[] = [];
  for (let i = 0; i < t.length - 1; i++) {
    const mid = (t[i] + t[i + 1]) / 2;
    result.push(Math.round(mid * 10) / 10);
  }
  return result;
}

export function mergeScenes(a: Scene[], b: Scene[]): Scene[] {
  const result = [...a];
  for (const sceneB of b) {
    let found = false;
    for (let i = 0; i < result.length; i++) {
      if (Math.abs(result[i].time - sceneB.time) < 0.05) {
        found = true;
        break;
      }
    }
    if (!found) {
      result.push(sceneB);
    }
  }
  result.sort((x, y) => x.time - y.time);
  return result;
}

export function transcriptText(cues: { start: number; text: string }[], max = 14000): string {
  const sorted = [...cues].sort((a, b) => a.start - b.start);
  const lines: string[] = [];
  for (const c of sorted) {
    if (!c.text) continue;
    const m = Math.floor(c.start / 60);
    const s = Math.floor(c.start % 60);
    lines.push(`[${m}:${s.toString().padStart(2, "0")}] ${c.text}`);
  }
  const joined = lines.join("\n");
  if (joined.length <= max) return joined;
  const half = Math.floor((max - 5) / 2);
  const head: string[] = [];
  let headLen = 0;
  for (const line of lines) {
    const add = head.length === 0 ? line.length : line.length + 1;
    if (headLen + add > half) break;
    head.push(line);
    headLen += add;
  }
  const tail: string[] = [];
  let tailLen = 0;
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    const add = tail.length === 0 ? line.length : line.length + 1;
    if (tailLen + add > half) break;
    tail.unshift(line);
    tailLen += add;
  }
  return head.join("\n") + "\n...\n" + tail.join("\n");
}

export function lengthRange(kind: VideoKind | undefined): { min: number; max: number } {
  if (kind === "cat") return { min: 7, max: 15 };
  if (kind === "review") return { min: 15, max: 36 };
  return { min: 7, max: 30 };
}

export function watchedLine(w: Watched): string {
  let about = w.about.trim();
  if (!about.endsWith(".")) about += ".";
  const kindText = w.kind === "cat"
    ? "Kind: cat clip, so aim for 7 to 15 seconds."
    : "Kind: review or demo, so aim for 15 to 36 seconds.";
  return `This video: ${about} ${kindText}`;
}
