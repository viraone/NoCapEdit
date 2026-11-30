/** "Post it again": one Story at several times. Each extra time becomes its own ordinary scheduled Story. */
import type { ScheduleBridge, ScheduleProjectRef, ScheduleWanted } from "./scheduleBridge";
import { fromLocalInput } from "./scheduleForm";

export const MAX_EXTRA_TIMES = 3;
/** Closer than this they would queue behind each other (the app waits 2 minutes after a share). */
export const MIN_APART_MS = 5 * 60_000;

/** The extra times asked for, all checked before anything is scheduled. */
export function extraTimes(main: number, texts: string[], now: number): { ok: true; times: number[] } | { ok: false; why: string } {
  if (texts.length > MAX_EXTRA_TIMES) return { ok: false, why: `At most ${MAX_EXTRA_TIMES} extra times.` };
  const times: number[] = [];
  for (const text of texts) {
    const at = fromLocalInput(text);
    if (at === null) return { ok: false, why: "Pick a day and time for every extra post, or remove it." };
    if (at <= now) return { ok: false, why: "An extra post's time has already passed." };
    if ([main, ...times].some((t) => Math.abs(t - at) < MIN_APART_MS)) return { ok: false, why: "Two of the posts are less than 5 minutes apart." };
    times.push(at);
  }
  return { ok: true, times: times.sort((a, b) => a - b) };
}

/** Schedules a copy of the Story `firstId` at each time. Returns the ones that did not happen. */
export async function addCopies(
  api: Pick<ScheduleBridge, "duplicate" | "add" | "discard" | "setMeta">,
  firstId: string,
  wanted: ScheduleWanted,
  times: number[],
  meta: { repeat: boolean; project?: ScheduleProjectRef },
): Promise<{ at: number; why: string }[]> {
  const failed: { at: number; why: string }[] = [];
  for (const at of times) {
    let draftId = "";
    try {
      const copy = await api.duplicate(firstId);
      if (!copy) {
        failed.push({ at, why: "the video could not be copied" });
        continue;
      }
      draftId = copy.draftId;
      const result = await api.add(draftId, { ...wanted, at });
      if (!result.ok) {
        failed.push({ at, why: result.why });
        await api.discard(draftId);
        continue;
      }
      await api.setMeta(draftId, meta).catch(() => failed.push({ at, why: "scheduled, but its repeat setting was not saved" }));
    } catch {
      failed.push({ at, why: "the app did not answer; look in the list before adding it again" });
    }
  }
  return failed;
}
