import { Clip } from "@/lib/models/project";

export function runBetween(clips: Clip[], anchorId: string, clickedId: string): string[] {
  const anchorIndex = clips.findIndex((c) => c.id === anchorId);
  const clickedIndex = clips.findIndex((c) => c.id === clickedId);

  if (anchorIndex === -1 || clickedIndex === -1 || anchorIndex === clickedIndex) {
    return [];
  }

  const start = Math.min(anchorIndex, clickedIndex);
  const end = Math.max(anchorIndex, clickedIndex);

  return clips.slice(start, end + 1).map((c) => c.id);
}

export function setRunFade(clips: Clip[], ids: string[], type: "fade" | "fadeblack" | "none"): void {
  const indices = ids
    .map((id) => clips.findIndex((c) => c.id === id))
    .filter((i) => i !== -1)
    .sort((a, b) => a - b);

  if (indices.length < 2) {
    return;
  }

  const lastIndex = indices[indices.length - 1];

  for (const index of indices) {
    if (index !== lastIndex) {
      clips[index].transition.type = type;
    }
  }
}

export function runHasFade(clips: Clip[], ids: string[]): boolean {
  const indices = ids
    .map((id) => clips.findIndex((c) => c.id === id))
    .filter((i) => i !== -1)
    .sort((a, b) => a - b);

  if (indices.length < 2) {
    return false;
  }

  const lastIndex = indices[indices.length - 1];

  for (const index of indices) {
    if (index !== lastIndex && clips[index].transition.type !== "none") {
      return true;
    }
  }

  return false;
}
