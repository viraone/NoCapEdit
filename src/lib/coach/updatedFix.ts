import type { ReplyItem } from "@/lib/coach/replyThread";
import { isStartTrimFix } from "@/lib/coach/promiseMatch";

export function updatedFix(fix: string, items: ReplyItem[]): string | null {
  if (!isStartTrimFix(fix)) return null;

  let startAt: number | null = null;
  for (const item of items) {
    if (item.startAt !== null) startAt = item.startAt;
  }
  if (startAt === null) return null;

  const match = /(\d+(?:\.\d+)?)\s*s\b/.exec(fix);
  if (!match) return null;

  const newFigure = `${Number(startAt.toFixed(1))} s`;
  const newText = fix.replace(match[0], newFigure);
  if (newText === fix) return null;
  return newText;
}
