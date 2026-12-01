/**
 * The pure rules for the "post" form: a flyer post to the feed. No DOM and no bridge calls here,
 * so they are easy to test.
 */
import type { ScheduledItem } from "./scheduleBridge";
import { fromLocalInput, nextHour, toLocalInput } from "@/lib/schedule/scheduleForm";

export interface PostFields {
  atText: string;
  caption: string;
  location: string;
  musicTitle: string;
  musicArtist: string;
}

export interface LastPost {
  caption: string;
  location: string;
}

const LAST_POST_KEY = "nocap-schedule-last-post";

/** JSON of {caption, location}; anything missing, wrong type or broken JSON gives "" for it. */
export function parseLastPost(text: string | null): LastPost {
  if (!text) return { caption: "", location: "" };
  try {
    const raw = JSON.parse(text) as unknown;
    if (raw === null || typeof raw !== "object") return { caption: "", location: "" };
    const obj = raw as Record<string, unknown>;
    return {
      caption: typeof obj.caption === "string" ? obj.caption : "",
      location: typeof obj.location === "string" ? obj.location : "",
    };
  } catch {
    return { caption: "", location: "" };
  }
}

export function readLastPost(): LastPost {
  try {
    return parseLastPost(localStorage.getItem(LAST_POST_KEY));
  } catch {
    return { caption: "", location: "" };
  }
}

export function saveLastPost(v: LastPost): void {
  try {
    localStorage.setItem(LAST_POST_KEY, JSON.stringify(v));
  } catch {
    // No storage (or it is full): the next post just starts blank.
  }
}

export function startFields(changing: ScheduledItem | null, last: LastPost, now: number): PostFields {
  if (changing) {
    const music = changing.options.music;
    return {
      atText: toLocalInput(changing.at),
      caption: changing.options.caption ?? "",
      location: changing.options.location ?? "",
      musicTitle: music ? music.title : "",
      musicArtist: music ? music.artist : "",
    };
  }
  return {
    atText: toLocalInput(nextHour(now)),
    caption: last.caption,
    location: last.location,
    musicTitle: "",
    musicArtist: "",
  };
}

const ALLOWED_EXTRA = new Set(["‘", "’", "“", "”", "–", "—", "…"]);

function badChars(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    const printableAscii = code >= 32 && code <= 126;
    const newline = code === 10 || code === 13;
    if (printableAscii || newline || ALLOWED_EXTRA.has(ch)) continue;
    if (seen.has(ch)) continue;
    seen.add(ch);
    out.push(ch);
  }
  return out;
}

export function postProblem(fields: PostFields, now: number): string | null {
  const at = fromLocalInput(fields.atText);
  if (at === null || at <= now) return "Pick a time in the future.";

  const title = fields.musicTitle.trim();
  const artist = fields.musicArtist.trim();
  if ((title === "") !== (artist === "")) return "Type both the song and the artist.";

  const bad = [...badChars(fields.caption), ...badChars(fields.location)];
  if (bad.length) return `The phone cannot type ${bad.join(" ")}. Take it out.`;

  return null;
}

export function postWanted(fields: PostFields): import("./scheduleBridge").ScheduleWanted {
  const title = fields.musicTitle.trim();
  const artist = fields.musicArtist.trim();
  return {
    kind: "post",
    at: fromLocalInput(fields.atText) ?? 0,
    audience: "story",
    highlight: "",
    options: {
      mute: false,
      overlay: "",
      overlayAt: "middle",
      linkUrl: "",
      linkLabel: "",
      linkAt: "bottom",
      music: title && artist ? { title, artist } : null,
      mentions: [],
      caption: fields.caption.trim(),
      location: fields.location.trim(),
    },
  };
}
