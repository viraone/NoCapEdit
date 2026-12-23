export interface AskedLength {
  min: number;
  max: number;
}

const SECONDS_RE = /(\d+)(?:\s*(?:[-–—]|to)\s*(\d+))?\s*(?:seconds?|sec)\b/gi;

function parseRange(match: RegExpMatchArray): { min: number; max: number } {
  const a = parseInt(match[1], 10);
  const b = match[2] ? parseInt(match[2], 10) : a;
  return { min: Math.min(a, b), max: Math.max(a, b) };
}

function isRejectPrefix(before: string): boolean {
  const lower = before.toLowerCase();
  return (
    lower.endsWith("first ") ||
    lower.endsWith("last ") ||
    lower.endsWith("opening ")
  );
}

function hasVideoWordAfter(message: string, index: number): boolean {
  // Only the words before the next full stop or new line count.
  const near = message.slice(index, index + 50).split(/[.\n]/)[0];
  return /\b(video|tiktok|reel|short|edit)\b/i.test(near);
}

export function askedLength(message: string): AskedLength | null {
  // Form B: "down to", "into", "into a", "make it", "make this", "keep it to"
  // followed by optional "about "/"a " and "N(–M) seconds"
  const formB1 =
    /(?:down to|into a|into|make it|make this|keep it to)\s+(?:about |a )?(\d+)(?:\s*(?:[-–—]|to)\s*(\d+))?\s*(?:seconds?|sec)\b/gi;
  for (const match of message.matchAll(formB1)) {
    const { min, max } = parseRange(match);
    if (min < 5 && max < 5) {
      continue;
    }
    return { min, max };
  }

  // Form B: "under", "no longer than", "at most", "keep the video under" followed by "N seconds" (min 0)
  const formB2 =
    /(?:keep the video under|no longer than|at most|under)\s+(\d+)(?:\s*(?:[-–—]|to)\s*(\d+))?\s*(?:seconds?|sec)\b/gi;
  for (const match of message.matchAll(formB2)) {
    const { max } = parseRange(match);
    if (max < 5) {
      continue;
    }
    return { min: 0, max };
  }

  // Form A: "<N>" or "<N>–<M>", then optional space or "-", then "second", "seconds" or "sec",
  // followed within 50 characters (no "." and no newline between) by video, tiktok, reel, short or edit (any case).
  for (const match of message.matchAll(SECONDS_RE)) {
    const index = match.index ?? 0;
    const before = message.slice(0, index);
    if (isRejectPrefix(before)) {
      continue;
    }
    const afterIndex = index + match[0].length;
    if (!hasVideoWordAfter(message, afterIndex)) {
      continue;
    }
    const { min, max } = parseRange(match);
    if (min < 5 && max < 5) {
      continue;
    }
    return { min, max };
  }

  return null;
}

function formatTime(seconds: number): string {
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function formatAsked(asked: AskedLength): string {
  if (asked.min === 0) {
    return `at most ${asked.max} s`;
  }
  if (asked.min === asked.max) {
    return `${asked.min} s`;
  }
  return `${asked.min}–${asked.max} s`;
}

export function lengthLine(
  seconds: number,
  asked: AskedLength,
  when: "about" | "atMost" | "now"
): { text: string; off: boolean } {
  const time = formatTime(seconds);
  let text: string;
  if (when === "about") {
    text = `After these steps: about ${time}.`;
  } else if (when === "atMost") {
    text = `After these steps: at most about ${time}.`;
  } else {
    text = `The video is now ${time}.`;
  }

  text += ` You asked for ${formatAsked(asked)}.`;

  const tooLong = seconds > asked.max + 1;
  const tooShort =
    asked.min > 0 &&
    seconds < (asked.min === asked.max ? asked.min * 0.9 : asked.min - 1);
  const off = tooLong || tooShort;

  if (tooLong) {
    const diff = Math.round(seconds - asked.max);
    text += ` That is ${diff} s too long.`;
  } else if (tooShort) {
    const diff = Math.round(asked.min - seconds);
    text += ` That is ${diff} s short.`;
  }

  return { text, off };
}
