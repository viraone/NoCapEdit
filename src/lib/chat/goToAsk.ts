export interface GoToAsk {
  /** Where the playhead goes, in seconds: never below 0, never past the video's length. */
  seconds: number;
  /** True when the producer asked to play from there ("play from 0:30"). */
  play: boolean;
  /** True when the time asked for is past the end of the video (seconds is then the length). */
  past: boolean;
}

const MOVE_VERBS = [
  "go to",
  "goto",
  "go back to",
  "jump to",
  "skip to",
  "seek to",
  "move to",
  "scrub to",
  "take me to",
  "move the playhead to",
  "put the playhead at",
  "playhead to",
];

const PLAY_VERBS = [
  "play from",
  "play at",
  "play it from",
  "play the video from",
  "start playing from",
  "start playing at",
];

const START_WORDS = ["start", "the start", "beginning", "the beginning", "the top"];
const END_WORDS = ["end", "the end"];

const START_POLITE = ["please", "pls", "ok", "okay", "now", "can you", "could you"];
const END_POLITE = ["please", "pls", "now"];

const TRAILING_WORDS = ["mark", "in the video", "of the video", "on the timeline"];

function normalize(message: string): string {
  let s = message.toLowerCase().trim();
  s = s.replace(/[.!?]+$/, "");
  s = s.replace(/\s+/g, " ").trim();
  return s;
}

function stripLeadingPolite(s: string): string {
  let changed = true;
  while (changed) {
    changed = false;
    for (const word of START_POLITE) {
      if (s === word) {
        return "";
      }
      if (s.startsWith(word + " ")) {
        s = s.slice(word.length + 1);
        changed = true;
        break;
      }
    }
  }
  return s;
}

function stripTrailingPolite(s: string): string {
  let changed = true;
  while (changed) {
    changed = false;
    for (const word of END_POLITE) {
      if (s === word) {
        return "";
      }
      if (s.endsWith(" " + word)) {
        s = s.slice(0, s.length - word.length - 1);
        changed = true;
        break;
      }
    }
  }
  return s;
}

function stripTrailingWords(s: string): string {
  let changed = true;
  while (changed) {
    changed = false;
    for (const word of TRAILING_WORDS) {
      if (s.endsWith(" " + word)) {
        s = s.slice(0, s.length - word.length - 1);
        changed = true;
        break;
      }
    }
  }
  return s;
}

function matchVerb(s: string): { rest: string; play: boolean } | null {
  const all = [
    ...MOVE_VERBS.map((v) => ({ v, play: false })),
    ...PLAY_VERBS.map((v) => ({ v, play: true })),
  ];
  all.sort((a, b) => b.v.length - a.v.length);
  for (const { v, play } of all) {
    if (s === v) {
      return { rest: "", play };
    }
    if (s.startsWith(v + " ")) {
      return { rest: s.slice(v.length + 1), play };
    }
  }
  return null;
}

function parseTime(s: string): number | null {
  // h:mm:ss
  const hms = /^(\d+):(\d{1,2}):(\d{2}(?:\.\d+)?)$/.exec(s);
  if (hms) {
    const h = parseInt(hms[1], 10);
    const m = parseInt(hms[2], 10);
    const sec = parseFloat(hms[3]);
    if (m >= 60 || sec >= 60) {
      return null;
    }
    return h * 3600 + m * 60 + sec;
  }

  // m:ss or mm:ss
  const ms = /^(\d+):(\d{2}(?:\.\d+)?)$/.exec(s);
  if (ms) {
    const m = parseInt(ms[1], 10);
    const sec = parseFloat(ms[2]);
    if (sec >= 60) {
      return null;
    }
    return m * 60 + sec;
  }

  // plain number with optional unit
  const num = /^(\d+(?:\.\d+)?)(?:\s*(s|sec|secs|second|seconds))?$/.exec(s);
  if (num) {
    return parseFloat(num[1]);
  }

  return null;
}

function parsePlace(s: string, length: number): number | null {
  if (s === "") {
    return null;
  }
  if (START_WORDS.includes(s)) {
    return 0;
  }
  if (END_WORDS.includes(s)) {
    return length;
  }
  return parseTime(s);
}

export function goToAsk(message: string, length: number): GoToAsk | null {
  if (!Number.isFinite(length) || length <= 0) {
    return null;
  }

  let s = normalize(message);
  s = stripLeadingPolite(s);
  s = stripTrailingPolite(s);
  s = s.trim();

  const verb = matchVerb(s);
  if (!verb) {
    return null;
  }

  let rest = verb.rest.trim();
  rest = stripTrailingWords(rest);
  rest = rest.trim();

  const asked = parsePlace(rest, length);
  if (asked === null) {
    return null;
  }

  const seconds = Math.min(Math.max(asked, 0), length);
  const past = asked > length + 0.05;

  return { seconds, play: verb.play, past };
}

function formatTime(asked: number): string {
  const seconds = Math.round(asked * 10) / 10;
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  const base = `${m}:${s.toString().padStart(2, "0")}`;
  const frac = seconds - total;
  if (Math.abs(frac) > 0.0001) {
    const d = Math.round(frac * 10);
    return `${base}.${d}`;
  }
  return base;
}

export function goToReply(found: GoToAsk): string {
  const time = formatTime(found.seconds);
  if (found.past) {
    return `The video is only ${time} long, so I went to the end.`;
  }
  if (found.play) {
    return `Playing from ${time}.`;
  }
  return `Moved to ${time}.`;
}

export function goToMark(found: GoToAsk): { label: string; preview: string } {
  const time = formatTime(found.seconds);
  if (found.past) {
    return { label: "The end", preview: `✓ At ${time} (the end)` };
  }
  if (found.play) {
    return { label: "From here", preview: `▶ Playing from ${time}` };
  }
  return { label: "You're here", preview: `✓ At ${time}` };
}
