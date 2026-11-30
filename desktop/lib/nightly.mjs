// "Rehearse the night before": which scheduled Story, if any, should be rehearsed now. A rehearsal
// stops before Share and throws the draft away; nothing here posts, or changes what posts.

export const NIGHTLY_FROM_HOUR = 20;
export const NIGHTLY_UNTIL_HOUR = 23;

/**
 * Between 8 and 11 in the evening: the earliest Story that posts tomorrow and still wants a rehearsal.
 * One that passed earlier today, or was already tried this evening, is left alone. (A change to the
 * Story clears its rehearsal, so it is tried again.)
 *
 * @template {{ id: string, status: string, at: number }} T
 * @param {T[]} items
 * @param {(id: string) => ({ at: number, ok: boolean } | null | undefined)} rehearsalOf
 * @param {number} now
 * @returns {T | null}
 */
export function nightlyDue(items, rehearsalOf, now) {
  const hour = new Date(now).getHours();
  if (hour < NIGHTLY_FROM_HOUR || hour >= NIGHTLY_UNTIL_HOUR) return null;
  const at = (/** @type {number} */ days, /** @type {number} */ h) => {
    const d = new Date(now);
    d.setDate(d.getDate() + days);
    d.setHours(h, 0, 0, 0);
    return d.getTime();
  };
  const today = at(0, 0);
  const evening = at(0, NIGHTLY_FROM_HOUR);
  const tomorrow = at(1, 0);
  const dayAfter = at(2, 0);
  const due = items
    .filter((item) => item.status === "scheduled" && item.at >= tomorrow && item.at < dayAfter)
    .sort((a, b) => a.at - b.at)
    .find((item) => {
      const last = rehearsalOf(item.id);
      return !last || (last.at < evening && !(last.ok && last.at >= today));
    });
  return due ?? null;
}
