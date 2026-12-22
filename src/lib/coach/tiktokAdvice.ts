import { postRates, type PostResult } from "@/lib/coach/postResults";

export interface AdviceLine {
  id: string;
  title: string;
  text: string;
  tone: "fix" | "keep";
}

export const ADVICE_NOTE = "Rules of thumb from these numbers, not TikTok's own targets.";

export function tiktokAdvice(p: PostResult): AdviceLine[] {
  const r = postRates(p);
  const viewers = r.viewers;
  const watched = r.watchedPercent;
  const full = typeof p.fullPercent === "number" ? p.fullPercent : null;
  const shares = r.sendsPer100;
  const comments = r.commentsPer100;

  const lines: AdviceLine[] = [];

  if (viewers !== null && viewers < 500) {
    lines.push({
      id: "few-views",
      tone: "fix",
      title: "Few people were shown it",
      text: `TikTok showed this to ${viewers} people. That is decided in the first second or two: change the opening line and the banner, then post it as a new video.`,
    });
  }

  if (watched !== null) {
    if (watched < 40) {
      lines.push({
        id: "leave-early",
        tone: "fix",
        title: "Viewers leave early",
        text: `On average people watched ${watched}% of it. Open on the line that says it works and cut everything before it.`,
      });
    } else if (watched < 70) {
      lines.push({
        id: "hold-half",
        tone: "fix",
        title: "They watch about half",
        text: `On average people watched ${watched}% of it. Cut the slowest piece in the middle so the proof comes sooner.`,
      });
    } else {
      lines.push({
        id: "they-stay",
        tone: "keep",
        title: "They stay",
        text: `On average people watched ${watched}% of it. Keep this opening and this length.`,
      });
    }
  }

  if (full !== null) {
    if (full < 15) {
      lines.push({
        id: "few-finish",
        tone: "fix",
        title: "Few reach the end",
        text: `Only ${full}% watched to the end, so most never saw your last line. Say the product name in the first half.`,
      });
    } else if (full >= 30) {
      lines.push({
        id: "strong-finish",
        tone: "keep",
        title: "Strong finish",
        text: `${full}% watched to the end. This ending works: use it again.`,
      });
    }
  }

  if (p.lengthSec !== null && p.lengthSec > 30 && watched !== null && watched < 50) {
    lines.push({
      id: "shorter",
      tone: "fix",
      title: "Try it shorter",
      text: `This one is ${p.lengthSec} seconds. Make the next one under 25 seconds.`,
    });
  }

  if (shares !== null && viewers !== null && viewers >= 500) {
    if (shares >= 1) {
      lines.push({
        id: "shared",
        tone: "keep",
        title: "People share it",
        text: `${shares} shares for every 100 viewers. Sharing is what spreads a video: make another one on this same point.`,
      });
    } else if (shares < 0.2) {
      lines.push({
        id: "not-shared",
        tone: "fix",
        title: "Almost nobody shared it",
        text: "Give people a reason to send it: one line someone would forward to a friend.",
      });
    }
  }

  if (comments !== null && viewers !== null && viewers >= 500 && comments >= 0.5) {
    lines.push({
      id: "talking",
      tone: "keep",
      title: "People are talking",
      text: "Answer the comments. A question asked there can be your next video.",
    });
  }

  return lines.slice(0, 4);
}
