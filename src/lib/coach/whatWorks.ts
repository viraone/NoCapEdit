// Pure helper comparing the user's own posts to surface what works.

import { PostResult, postRates } from "@/lib/coach/postResults";
import { isQuestionHook } from "@/lib/coach/questionHook";

export type Measure = "sends" | "watched";

export interface Group {
  name: string;
  posts: number;
  value: number; // median of the measure in that group, 1 decimal
}

export interface Finding {
  id: "length" | "time" | "day" | "question";
  title: string;
  groups: Group[]; // best first
  verdict: string;
}

export interface Works {
  measure: Measure | null;
  measureName: string;
  counted: number;
  findings: Finding[];
  bestHooks: { name: string; hook: string; value: number; skipPercent: number | null }[];
  note: string;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return round1(sorted[mid]);
  return round1((sorted[mid - 1] + sorted[mid]) / 2);
}

interface Measured {
  post: PostResult;
  value: number;
}

function lengthGroup(lengthSec: number): string {
  if (lengthSec < 15) return "Under 15 s";
  if (lengthSec < 30) return "15-30 s";
  if (lengthSec <= 60) return "30-60 s";
  return "Over 60 s";
}

function timeGroup(hour: number): string {
  if (hour >= 5 && hour <= 11) return "Morning";
  if (hour >= 12 && hour <= 16) return "Afternoon";
  if (hour >= 17 && hour <= 21) return "Evening";
  return "Night";
}

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function dayGroup(postedAt: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(postedAt);
  if (!m) return null;
  const y = parseInt(m[1], 10);
  const mo = parseInt(m[2], 10);
  const d = parseInt(m[3], 10);
  const date = new Date(y, mo - 1, d);
  return DAY_NAMES[date.getDay()];
}

function buildFinding(
  id: Finding["id"],
  title: string,
  measured: Measured[],
  groupOf: (m: Measured) => string | null,
): Finding | null {
  const buckets = new Map<string, number[]>();
  for (const m of measured) {
    const g = groupOf(m);
    if (g === null) continue;
    const arr = buckets.get(g);
    if (arr) arr.push(m.value);
    else buckets.set(g, [m.value]);
  }
  const groups: Group[] = [];
  for (const [name, values] of buckets) {
    groups.push({ name, posts: values.length, value: median(values) });
  }
  if (groups.length === 0) return null;
  groups.sort((a, b) => b.value - a.value);

  const eligible = groups.filter((g) => g.posts >= 2);
  let verdict: string;
  if (eligible.length >= 2) {
    const best = eligible[0];
    verdict = `${best.name} did best so far (${best.value} from ${best.posts} posts).`;
  } else {
    verdict = "Not enough posts yet to say. At least two groups need 2 posts each.";
  }
  return { id, title, groups, verdict };
}

export function whatWorks(posts: PostResult[]): Works {
  const sendsCounted: Measured[] = [];
  const watchedCounted: Measured[] = [];
  for (const p of posts) {
    const r = postRates(p);
    if (r.sendsPer100 !== null) sendsCounted.push({ post: p, value: r.sendsPer100 });
    if (r.watchedPercent !== null) watchedCounted.push({ post: p, value: r.watchedPercent });
  }

  let measure: Measure | null = null;
  let measureName = "";
  let measured: Measured[] = [];

  if (sendsCounted.length >= 3) {
    measure = "sends";
    measureName = "Sends per 100 viewers";
    measured = sendsCounted;
  } else if (watchedCounted.length >= 3) {
    measure = "watched";
    measureName = "Share watched on average";
    measured = watchedCounted;
  }

  if (measure === null) {
    return {
      measure: null,
      measureName: "",
      counted: 0,
      findings: [],
      bestHooks: [],
      note: "Add the numbers of at least 3 posts (viewers with sends, or length with average watch time) to compare.",
    };
  }

  const counted = measured.length;

  const findings: Finding[] = [];
  const lengthFinding = buildFinding("length", "Length", measured, (m) =>
    m.post.lengthSec === null ? null : lengthGroup(m.post.lengthSec),
  );
  if (lengthFinding) findings.push(lengthFinding);

  const timeFinding = buildFinding("time", "Posting time", measured, (m) => {
    if (m.post.postedAt === "") return null;
    const hm = /T(\d{2}):/.exec(m.post.postedAt);
    if (!hm) return null;
    return timeGroup(parseInt(hm[1], 10));
  });
  if (timeFinding) findings.push(timeFinding);

  const dayFinding = buildFinding("day", "Day", measured, (m) =>
    m.post.postedAt === "" ? null : dayGroup(m.post.postedAt),
  );
  if (dayFinding) findings.push(dayFinding);

  const questionFinding = buildFinding(
    "question",
    "How you opened",
    measured,
    (m) => {
      if (m.post.hook.trim() === "") return null;
      return isQuestionHook(m.post.hook) ? "Question" : "Other";
    },
  );
  if (questionFinding) findings.push(questionFinding);

  const bestHooks = [...measured]
    .filter((m) => m.post.hook.trim() !== "")
    .sort((a, b) => b.value - a.value)
    .slice(0, 3)
    .map((m) => ({
      name: m.post.name,
      hook: m.post.hook,
      value: m.value,
      skipPercent: m.post.skipPercent,
    }));

  const note =
    counted < 10
      ? `Based on only ${counted} posts: treat it as a hint, not a rule.`
      : `Based on ${counted} posts.`;

  return { measure, measureName, counted, findings, bestHooks, note };
}
