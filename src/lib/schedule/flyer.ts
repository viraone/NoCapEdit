export interface Flyer {
  date: { month: number; day: number } | null;
  time: { hour: number; minute: number } | null;
  weekday: string;
  venue: string;
  title: string;
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** The show's local date and time in ms. No date: null. Use the current year; if that is more than
 * 60 days before now, use next year. No time: 23:59 on that day. */
export function showAt(flyer: Flyer, now: number): number | null {
  if (!flyer.date) return null;
  const nowDate = new Date(now);
  const year = nowDate.getFullYear();
  const monthIndex = flyer.date.month - 1;
  const day = flyer.date.day;
  let at = new Date(year, monthIndex, day, 23, 59, 0, 0).getTime();
  if (at < now - 60 * 24 * 60 * 60 * 1000) {
    at = new Date(year + 1, monthIndex, day, 23, 59, 0, 0).getTime();
  }
  if (flyer.time) {
    const d = new Date(at);
    d.setHours(flyer.time.hour, flyer.time.minute, 0, 0);
    at = d.getTime();
  }
  return at;
}

/** When flyer.weekday is an English weekday name and differs from the weekday of showAt,
 * "The flyer says <Weekday>, but that date is a <Other>. Check the date."; otherwise "". */
export function weekdayNote(flyer: Flyer, now: number): string {
  const at = showAt(flyer, now);
  if (at === null) return "";
  const claimed = flyer.weekday.trim();
  if (!claimed) return "";
  const lower = claimed.toLowerCase();
  const isWeekday = WEEKDAYS.some((w) => w.toLowerCase() === lower);
  if (!isWeekday) return "";
  const actual = WEEKDAYS[new Date(at).getDay()];
  const actualLower = actual.toLowerCase();
  if (lower === actualLower) return "";
  const display = WEEKDAYS.find((w) => w.toLowerCase() === lower) ?? claimed;
  return `The flyer says ${display}, but that date is a ${actual}. Check the date.`;
}

/** "Day before, 6 PM" (18:00 the day before) and "Show day, 10 AM" (10:00 that day), keeping only
 * those more than 5 minutes after now and before show. */
export function suggestTimes(show: number, now: number): { label: string; at: number }[] {
  const out: { label: string; at: number }[] = [];
  const showDate = new Date(show);
  const dayBefore = new Date(showDate);
  dayBefore.setDate(dayBefore.getDate() - 1);
  dayBefore.setHours(18, 0, 0, 0);
  const showDay = new Date(showDate);
  showDay.setHours(10, 0, 0, 0);
  const candidates = [
    { label: "Day before, 6 PM", at: dayBefore.getTime() },
    { label: "Show day, 10 AM", at: showDay.getTime() },
  ];
  for (const c of candidates) {
    if (c.at > now + 5 * 60 * 1000 && c.at < show) out.push(c);
  }
  return out;
}

function formatTime(hour: number, minute: number): string {
  const period = hour >= 12 ? "PM" : "AM";
  let h = hour % 12;
  if (h === 0) h = 12;
  if (minute === 0) return `${h}${period}`;
  const mm = minute < 10 ? `0${minute}` : `${minute}`;
  return `${h}:${mm}${period}`;
}

/** Only when flyer has a date and a time and the show is after now: ["<WEEKDAY> <time>",
 * "TONIGHT <time>"], e.g. ["FRIDAY 8PM", "TONIGHT 8PM"]; minutes shown only when not 0
 * ("FRIDAY 7:30PM"). Plain ASCII. */
export function suggestWords(flyer: Flyer, now: number): string[] {
  if (!flyer.date || !flyer.time) return [];
  const at = showAt(flyer, now);
  if (at === null || at <= now) return [];
  const weekday = WEEKDAYS[new Date(at).getDay()].toUpperCase();
  const time = formatTime(flyer.time.hour, flyer.time.minute);
  return [`${weekday} ${time}`, `TONIGHT ${time}`];
}

/** Those at or after show. */
export function lateTimes(times: number[], show: number): number[] {
  return times.filter((t) => t >= show);
}
