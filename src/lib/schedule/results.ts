import type { StoryResults } from "./scheduleBridge";

const DAY_MS = 24 * 60 * 60 * 1000;

function word(n: number, singular: string, plural: string): string {
  return `${n} ${n === 1 ? singular : plural}`;
}

/** A one-line summary of the numbers, in a fixed order. */
export function resultsLine(r: StoryResults): string {
  const n = r.numbers;
  const parts: string[] = [];
  if (n.views !== undefined) parts.push(word(n.views, "view", "views"));
  if (n.viewers !== undefined) parts.push(word(n.viewers, "viewer", "viewers"));
  if (n.linkClicks !== undefined) parts.push(word(n.linkClicks, "link tap", "link taps"));
  if (n.likes !== undefined && n.likes > 0) parts.push(word(n.likes, "like", "likes"));
  if (n.replies !== undefined && n.replies > 0) parts.push(word(n.replies, "reply", "replies"));
  if (n.shares !== undefined && n.shares > 0) parts.push(word(n.shares, "share", "shares"));
  if (n.profileVisits !== undefined && n.profileVisits > 0) parts.push(word(n.profileVisits, "profile visit", "profile visits"));
  return parts.join(" · ");
}

/** True when the Story was still up when the numbers were read, so they can still rise. */
export function stillCounting(r: StoryResults): boolean {
  return r.at < r.postedAt + DAY_MS;
}

/** The final Story with the most link taps (ties by views), or null when fewer than 2 are final. */
export function bestTime(list: StoryResults[]): StoryResults | null {
  const final = list.filter((r) => !stillCounting(r));
  if (final.length < 2) return null;
  let best = final[0];
  for (const r of final) {
    const clicks = r.numbers.linkClicks ?? 0;
    const bestClicks = best.numbers.linkClicks ?? 0;
    if (clicks > bestClicks || (clicks === bestClicks && (r.numbers.views ?? 0) > (best.numbers.views ?? 0))) {
      best = r;
    }
  }
  return best;
}
