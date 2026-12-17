/** What a range player should do at project time `time`. */
export type RangeStep = "continue" | "pause" | { seek: number };

/** Pure. `time` inside [from, to) -> "continue". At or past `to` (time >= to): loop true -> { seek: from }, loop false -> "pause". Before `from` by more than 0.5 s -> "pause" (the user moved away). */
export function rangeStep(time: number, from: number, to: number, loop: boolean): RangeStep {
  if (time >= to) {
    return loop ? { seek: from } : "pause";
  }
  if (time < from - 0.5) {
    return "pause";
  }
  return "continue";
}
