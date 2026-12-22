// Pure helpers for the results of posts the user types in from Instagram Insights.

export interface PostResult {
  id: string;
  projectId: string | null;
  name: string;
  hook: string;
  postedAt: string; // "2026-12-03T19:30" local, or ""
  lengthSec: number | null;
  views: number | null;
  reach: number | null;
  avgWatchSec: number | null;
  skipPercent: number | null;
  likes: number | null;
  comments: number | null;
  sends: number | null;
  saves: number | null;
  follows: number | null;
  savedAt: string; // "2026-12-03"
  /** Which app the numbers came from. Missing = Instagram (older saved posts). */
  platform?: "tiktok";
  /** TikTok's "Watched full video", a percent 0-100. */
  fullPercent?: number | null;
}

const KEY = "reelflow.coach.posts";
const MAX_POSTS = 200;

/** "1,234" -> 1234; "1.2K"/"1.2k" -> 1200; "3.4M" -> 3400000; "87" -> 87; " 0 " -> 0; else null. Whole numbers (round). */
export function parseCount(text: string): number | null {
  const t = text.trim();
  if (!t) return null;
  const m = /^(\d+(?:\.\d+)?)([km])?$/i.exec(t.replace(/,/g, ""));
  if (!m) return null;
  const num = parseFloat(m[1]);
  if (!Number.isFinite(num)) return null;
  const mult = m[2] ? (m[2].toLowerCase() === "k" ? 1000 : 1000000) : 1;
  return Math.round(num * mult);
}

/** "12" -> 12; "12.5" -> 12.5; "12s"/"12 sec" -> 12; "0:12" -> 12; "1:05" -> 65; "1m 5s" -> 65; else null. */
export function parseSeconds(text: string): number | null {
  const t = text.trim();
  if (!t) return null;
  // m:ss or h:mm:ss
  const colon = /^(\d+):(\d{1,2})(?::(\d{1,2}))?$/.exec(t);
  if (colon) {
    const parts = [colon[1], colon[2], colon[3]].filter((x) => x !== undefined) as string[];
    let total = 0;
    for (const p of parts) total = total * 60 + parseInt(p, 10);
    return total;
  }
  // "1m 5s" / "1m5s" / "1 min 5 sec"
  const ms = /^(\d+(?:\.\d+)?)\s*m(?:in(?:ute)?s?)?\s*(\d+(?:\.\d+)?)\s*s(?:ec(?:ond)?s?)?$/i.exec(t);
  if (ms) {
    return parseFloat(ms[1]) * 60 + parseFloat(ms[2]);
  }
  // "1h 5m"
  const hm = /^(\d+(?:\.\d+)?)\s*h(?:r|our)?s?\s*(\d+(?:\.\d+)?)\s*m(?:in(?:ute)?s?)?$/i.exec(t);
  if (hm) {
    return parseFloat(hm[1]) * 3600 + parseFloat(hm[2]) * 60;
  }
  // "1h 5m 5s"
  const hms = /^(\d+(?:\.\d+)?)\s*h(?:r|our)?s?\s*(\d+(?:\.\d+)?)\s*m(?:in(?:ute)?s?)?\s*(\d+(?:\.\d+)?)\s*s(?:ec(?:ond)?s?)?$/i.exec(t);
  if (hms) {
    return parseFloat(hms[1]) * 3600 + parseFloat(hms[2]) * 60 + parseFloat(hms[3]);
  }
  // "1m"
  const onlyM = /^(\d+(?:\.\d+)?)\s*m(?:in(?:ute)?s?)?$/i.exec(t);
  if (onlyM) return parseFloat(onlyM[1]) * 60;
  // "5s" / "5 sec" / "5"
  const onlyS = /^(\d+(?:\.\d+)?)\s*(?:s(?:ec(?:ond)?s?)?)?$/i.exec(t);
  if (onlyS) return parseFloat(onlyS[1]);
  return null;
}

/** "45%" or "45" -> 45; "45.5 %" -> 45.5; above 100, negative, "" -> null. */
export function parsePercent(text: string): number | null {
  const t = text.trim();
  if (!t) return null;
  const m = /^(\d+(?:\.\d+)?)\s*%?$/.exec(t);
  if (!m) return null;
  const num = parseFloat(m[1]);
  if (!Number.isFinite(num) || num < 0 || num > 100) return null;
  return num;
}

export interface PostRates {
  viewers: number | null;
  watchedPercent: number | null;
  likesPer100: number | null;
  sendsPer100: number | null;
  savesPer100: number | null;
  commentsPer100: number | null;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/** viewers = reach when > 0, else views when > 0, else null. watchedPercent = avgWatchSec / lengthSec * 100 when both known and lengthSec > 0 (may exceed 100: replays). xPer100 = x / viewers * 100 when x and viewers known. All rounded to 1 decimal. */
export function postRates(p: PostResult): PostRates {
  const viewers =
    p.reach !== null && p.reach > 0 ? p.reach : p.views !== null && p.views > 0 ? p.views : null;

  let watchedPercent: number | null = null;
  if (p.avgWatchSec !== null && p.lengthSec !== null && p.lengthSec > 0) {
    watchedPercent = round1((p.avgWatchSec / p.lengthSec) * 100);
  }

  const per100 = (x: number | null): number | null =>
    x !== null && viewers !== null && viewers > 0 ? round1((x / viewers) * 100) : null;

  return {
    viewers,
    watchedPercent,
    likesPer100: per100(p.likes),
    sendsPer100: per100(p.sends),
    savesPer100: per100(p.saves),
    commentsPer100: per100(p.comments),
  };
}

/** Only known ones, in order: "Viewers" ("1200"), "Watched on average" ("54%"), "Watched to the end" (from fullPercent, "22%"), "Skipped early" (from skipPercent, "45%"), "Likes per 100 viewers" ("8.5"), "Sends per 100 viewers" (or "Shares per 100 viewers" when platform is "tiktok"), "Saves per 100 viewers", "Comments per 100 viewers". */
export function rateLines(p: PostResult): { label: string; value: string }[] {
  const r = postRates(p);
  const lines: { label: string; value: string }[] = [];
  if (r.viewers !== null) lines.push({ label: "Viewers", value: String(r.viewers) });
  if (r.watchedPercent !== null) lines.push({ label: "Watched on average", value: `${r.watchedPercent}%` });
  if (typeof p.fullPercent === "number") lines.push({ label: "Watched to the end", value: `${p.fullPercent}%` });
  if (p.skipPercent !== null) lines.push({ label: "Skipped early", value: `${p.skipPercent}%` });
  if (r.likesPer100 !== null) lines.push({ label: "Likes per 100 viewers", value: String(r.likesPer100) });
  if (r.sendsPer100 !== null) {
    const sendsLabel = p.platform === "tiktok" ? "Shares per 100 viewers" : "Sends per 100 viewers";
    lines.push({ label: sendsLabel, value: String(r.sendsPer100) });
  }
  if (r.savesPer100 !== null) lines.push({ label: "Saves per 100 viewers", value: String(r.savesPer100) });
  if (r.commentsPer100 !== null) lines.push({ label: "Comments per 100 viewers", value: String(r.commentsPer100) });
  return lines;
}

function postedAtDesc(a: PostResult, b: PostResult): number {
  if (a.postedAt === b.postedAt) return 0;
  if (a.postedAt === "") return 1;
  if (b.postedAt === "") return -1;
  return a.postedAt < b.postedAt ? 1 : -1;
}

function normalize(list: unknown): PostResult[] {
  if (!Array.isArray(list)) return [];
  return list.filter((e): e is PostResult => !!e && typeof e === "object" && typeof (e as PostResult).id === "string");
}

/** Kept in localStorage under "reelflow.coach.posts"; broken or missing JSON gives []; entries without a string id are dropped. */
export function loadPosts(): PostResult[] {
  try {
    const all: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return normalize(all);
  } catch {
    return [];
  }
}

/** savePost replaces the entry with the same id or adds it; the returned list is sorted newest postedAt first (empty postedAt last); at most 200 kept. */
export function savePost(p: PostResult): PostResult[] {
  const list = loadPosts().filter((e) => e.id !== p.id);
  list.push(p);
  list.sort(postedAtDesc);
  const kept = list.slice(0, MAX_POSTS);
  localStorage.setItem(KEY, JSON.stringify(kept));
  return kept;
}

/** removePost drops the entry with the given id; the returned list is sorted newest postedAt first (empty postedAt last); at most 200 kept. */
export function removePost(id: string): PostResult[] {
  const list = loadPosts().filter((e) => e.id !== id);
  list.sort(postedAtDesc);
  const kept = list.slice(0, MAX_POSTS);
  localStorage.setItem(KEY, JSON.stringify(kept));
  return kept;
}
