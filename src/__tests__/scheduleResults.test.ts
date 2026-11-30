import { describe, it, expect } from "vitest";
import { resultsLine, stillCounting, bestTime } from "@/lib/schedule/results";
import type { StoryResults } from "@/lib/schedule/scheduleBridge";

const DAY = 24 * 60 * 60 * 1000;

function r(at: number, postedAt: number, numbers: StoryResults["numbers"]): StoryResults {
  return { at, postedAt, numbers };
}

describe("resultsLine", () => {
  it("shows the example line", () => {
    const line = resultsLine(r(0, 0, { views: 16, viewers: 12, linkClicks: 1, likes: 1 }));
    expect(line).toBe("16 views · 12 viewers · 1 link tap · 1 like");
  });

  it("uses singular for one", () => {
    expect(resultsLine(r(0, 0, { views: 1, replies: 1 }))).toBe("1 view · 1 reply");
  });

  it("always shows views, viewers and link taps when present, even 0", () => {
    expect(resultsLine(r(0, 0, { views: 0, viewers: 0, linkClicks: 0 }))).toBe("0 views · 0 viewers · 0 link taps");
  });

  it("hides the others when 0", () => {
    expect(resultsLine(r(0, 0, { views: 5, likes: 0, replies: 0, shares: 0, profileVisits: 0 }))).toBe("5 views");
  });

  it("follows the fixed order", () => {
    const line = resultsLine(r(0, 0, { profileVisits: 2, shares: 3, replies: 4, likes: 5, linkClicks: 6, viewers: 7, views: 8 }));
    expect(line).toBe("8 views · 7 viewers · 6 link taps · 5 likes · 4 replies · 3 shares · 2 profile visits");
  });
});

describe("stillCounting", () => {
  it("is true before 24 hours", () => {
    expect(stillCounting(r(1000, 0, {}))).toBe(true);
  });

  it("is false at or after 24 hours", () => {
    expect(stillCounting(r(DAY, 0, {}))).toBe(false);
    expect(stillCounting(r(DAY + 1, 0, {}))).toBe(false);
  });
});

describe("bestTime", () => {
  const final = (linkClicks: number, views: number): StoryResults =>
    r(DAY, 0, { linkClicks, views });

  it("is null when fewer than 2 are final", () => {
    expect(bestTime([])).toBeNull();
    expect(bestTime([final(1, 1)])).toBeNull();
    expect(bestTime([final(1, 1), r(0, 0, { linkClicks: 9, views: 9 })])).toBeNull();
  });

  it("picks the final one with most link taps", () => {
    const a = final(1, 100);
    const b = final(5, 10);
    expect(bestTime([a, b])).toBe(b);
  });

  it("breaks ties by most views", () => {
    const a = final(5, 10);
    const b = final(5, 20);
    expect(bestTime([a, b])).toBe(b);
  });

  it("ignores still-counting entries", () => {
    const a = final(2, 1);
    const b = final(3, 1);
    const counting = r(0, 0, { linkClicks: 99, views: 99 });
    expect(bestTime([a, b, counting])).toBe(b);
  });
});
