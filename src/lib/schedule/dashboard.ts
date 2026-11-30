/**
 * Pure helpers for the Schedule dashboard: grouping queued Stories into sections, the next-up
 * countdown, the week strip, quick time buttons, template slots, and a content stamp. No React,
 * no DOM, no window — everything works on plain numbers and Dates in local time.
 */
import type { ScheduledItem, ScheduleTemplate, ScheduleWanted } from "./scheduleBridge";

export type SectionKey = "needsYou" | "today" | "tomorrow" | "week" | "later" | "history";

const SECTION_TITLES: Record<SectionKey, string> = {
  needsYou: "Needs you",
  today: "Today",
  tomorrow: "Tomorrow",
  week: "This week",
  later: "Later",
  history: "History",
};

const SECTION_ORDER: SectionKey[] = ["needsYou", "today", "tomorrow", "week", "later", "history"];

const dayDiff = (at: number, now: number): number => {
  const a = new Date(at);
  const n = new Date(now);
  const a0 = new Date(a.getFullYear(), a.getMonth(), a.getDate());
  const n0 = new Date(n.getFullYear(), n.getMonth(), n.getDate());
  return Math.round((a0.getTime() - n0.getTime()) / 86_400_000);
};

const byAtAsc = (a: ScheduledItem, b: ScheduledItem): number => a.at - b.at;

/** Groups queued Stories into the dashboard's sections, in order, dropping empty ones. */
export function sections(
  items: ScheduledItem[],
  now: number,
): { key: SectionKey; title: string; items: ScheduledItem[] }[] {
  const buckets: Record<SectionKey, ScheduledItem[]> = {
    needsYou: [],
    today: [],
    tomorrow: [],
    week: [],
    later: [],
    history: [],
  };

  for (const item of items) {
    if (item.status === "needsYou" || item.status === "missed") {
      buckets.needsYou.push(item);
    } else if (item.status === "shared") {
      buckets.history.push(item);
    } else {
      const diff = dayDiff(item.at, now);
      if (diff <= 0) buckets.today.push(item);
      else if (diff === 1) buckets.tomorrow.push(item);
      else if (diff <= 6) buckets.week.push(item);
      else buckets.later.push(item);
    }
  }

  buckets.needsYou.sort((a, b) => a.at - b.at);
  buckets.history.sort((a, b) => (b.finishedAt ?? b.at) - (a.finishedAt ?? a.at));
  buckets.today.sort(byAtAsc);
  buckets.tomorrow.sort(byAtAsc);
  buckets.week.sort(byAtAsc);
  buckets.later.sort(byAtAsc);

  const out: { key: SectionKey; title: string; items: ScheduledItem[] }[] = [];
  for (const key of SECTION_ORDER) {
    if (buckets[key].length > 0) out.push({ key, title: SECTION_TITLES[key], items: buckets[key] });
  }
  return out;
}

/** The next scheduled Story: the "scheduled" item with the smallest `at`, or null. */
export function nextUp(items: ScheduledItem[], now: number): ScheduledItem | null {
  void now;
  let best: ScheduledItem | null = null;
  for (const item of items) {
    if (item.status !== "scheduled") continue;
    if (best === null || item.at < best.at) best = item;
  }
  return best;
}

/** A short, rounded-down countdown: "now", "in 12 min", "in 2 h 5 min", "in 3 d 4 h". */
export function countdownText(at: number, now: number): string {
  const diff = at - now;
  if (diff < 60_000) return "now";
  const totalMin = Math.floor(diff / 60_000);
  if (totalMin < 60) return `in ${totalMin} min`;
  const totalH = Math.floor(diff / 3_600_000);
  if (totalH < 24) {
    const min = Math.floor((diff % 3_600_000) / 60_000);
    return min > 0 ? `in ${totalH} h ${min} min` : `in ${totalH} h`;
  }
  const days = Math.floor(diff / 86_400_000);
  const hours = Math.floor((diff % 86_400_000) / 3_600_000);
  return hours > 0 ? `in ${days} d ${hours} h` : `in ${days} d`;
}

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Exactly 7 days starting today, each with the non-shared items on that date, ascending. */
export function weekDays(
  items: ScheduledItem[],
  now: number,
): { at: number; label: string; date: number; items: ScheduledItem[] }[] {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const out: { at: number; label: string; date: number; items: ScheduledItem[] }[] = [];
  for (let i = 0; i < 7; i++) {
    const day = new Date(today);
    day.setDate(today.getDate() + i);
    const dayStart = day.getTime();
    const dayEnd = new Date(day);
    dayEnd.setDate(day.getDate() + 1);
    const dayItems = items
      .filter((it) => it.status !== "shared" && it.at >= dayStart && it.at < dayEnd.getTime())
      .sort(byAtAsc);
    out.push({ at: dayStart, label: DAY_LABELS[day.getDay()], date: day.getDate(), items: dayItems });
  }
  return out;
}

/** Quick time buttons: one hour, one day, one week from `current`. */
export function quickTimes(current: number): { label: string; at: number }[] {
  const plusHour = new Date(current);
  plusHour.setHours(plusHour.getHours() + 1);
  const plusDay = new Date(current);
  plusDay.setDate(plusDay.getDate() + 1);
  const plusWeek = new Date(current);
  plusWeek.setDate(plusWeek.getDate() + 7);
  return [
    { label: "+1 hour", at: plusHour.getTime() },
    { label: "+1 day", at: plusDay.getTime() },
    { label: "+1 week", at: plusWeek.getTime() },
  ];
}

/** The next time strictly after `now` on `template.weekday` at `template.time` ("HH:MM"). */
export function templateSlot(template: ScheduleTemplate, now: number): number {
  const [hh, mm] = template.time.split(":").map(Number);
  const base = new Date(now);
  base.setHours(hh, mm, 0, 0);
  const delta = (template.weekday - base.getDay() + 7) % 7;
  base.setDate(base.getDate() + delta);
  if (base.getTime() <= now) base.setDate(base.getDate() + 7);
  return base.getTime();
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Builds a weekly template from a scheduled item: same weekday and clock time, copied options. */
export function templateFrom(source: ScheduleWanted, name: string, id: string): ScheduleTemplate {
  const d = new Date(source.at);
  return {
    id,
    name: name.trim(),
    weekday: d.getDay(),
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
    audience: source.audience,
    highlight: source.highlight,
    options: {
      ...source.options,
      mentions: [...source.options.mentions],
      music: source.options.music ? { ...source.options.music } : null,
    },
  };
}

/** FNV-1a over the project's JSON with `updatedAt` zeroed, so only real content changes the stamp. */
export function projectStamp(project: object): number {
  const json = JSON.stringify({ ...project, updatedAt: 0 });
  let hash = 0x811c9dc5;
  for (let i = 0; i < json.length; i++) {
    hash ^= json.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}
