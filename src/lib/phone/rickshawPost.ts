// The weekly Rickshaw show caption. It decides who is mentioned, so the words are fixed here, never written by AI.
import { withAlwaysTagged } from "./lineup";
import { buildRickshawPost, formatShowDate, nextFriday, pickHashtags } from "@/lib/ai/rickshawPost";

export type Comic = { name: string; billing: "headliner" | "feature"; city: string; handle: string };

export type RickshawReply =
  | { ok: true; comics: Comic[]; date: { month: number; day: number } | null }
  | { ok: false; reason: string };

type RickshawBridge = {
  read(data: Uint8Array): Promise<RickshawReply>;
  save(comics: Comic[]): Promise<{ ok: boolean }>;
};

/** The desktop app's flyer reader, or null on the website. */
export function rickshawBridge(): RickshawBridge | null {
  if (typeof window === "undefined") return null;
  const desktop = (window as unknown as { nocapDesktop?: { rickshaw?: RickshawBridge } }).nocapDesktop;
  return desktop?.rickshaw ?? null;
}

/** Today when it is a Friday, else the next Friday (from a Saturday, 6 days later). */
export const showFriday = nextFriday;

/** English month name and ordinal day, no year: "December 18th". */
export const dateWords = formatShowDate;

/** "" when flyer is null or matches friday; else the mismatch warning. */
export function dateWarning(flyer: { month: number; day: number } | null, friday: Date): string {
  if (!flyer) return "";
  if (flyer.month === friday.getMonth() + 1 && flyer.day === friday.getDate()) return "";
  return `The flyer says ${formatShowDate(new Date(friday.getFullYear(), flyer.month - 1, flyer.day))}, but this Friday is ${dateWords(friday)}.`;
}

/** Cleaned lower-cased handle without "@", "" when nothing typed, null when invalid. */
export function cleanHandle(typed: string): string | null {
  let s = typed.trim();
  if (!s) return "";
  const m = s.match(/^https?:\/\/(?:www\.)?instagram\.com\/([^/?#]+)/i);
  if (m) s = m[1];
  if (s.startsWith("@")) s = s.slice(1);
  s = s.toLowerCase();
  if (s.length > 30) return null;
  if (!/^[a-z0-9._]+$/.test(s)) return null;
  return s;
}

function stripAccents(name: string): string {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function comicText(c: Comic): string {
  const h = cleanHandle(c.handle);
  if (h === null) return "";
  if (h === "") return stripAccents(c.name);
  return `@${h}`;
}

/** The caption, or null when the lineup is not usable. */
export function showCaption(comics: Comic[], friday: Date, random: () => number = Math.random): string | null {
  const heads = comics.filter((c) => c.billing === "headliner");
  if (heads.length !== 1) return null;
  const seen = new Set<string>();
  for (const c of comics) {
    const h = cleanHandle(c.handle);
    if (h === null) return null;
    if (h !== "") {
      if (seen.has(h)) return null;
      seen.add(h);
    }
  }
  const head = comicText(heads[0]);
  const features = comics.filter((c) => c.billing === "feature").map(comicText);
  return buildRickshawPost({ headliner: head, features, date: formatShowDate(friday), hashtags: pickHashtags(random) });
}

/** The non-empty valid handles, cleaned, in order. */
export function comicHandles(comics: Comic[]): string[] {
  const out: string[] = [];
  for (const c of comics) {
    const h = cleanHandle(c.handle);
    if (h) out.push(h);
  }
  return out;
}

/** The Tag people box text with comics in front and before/comics dropped. */
export function peopleWith(box: string, comics: string[], before: string[]): string {
  const drop = new Set([...before, ...comics].map((n) => n.replace(/^@/, "").toLowerCase()));
  const left = box.split(/\s+/).filter(Boolean).filter((n) => !drop.has(n.replace(/^@/, "").toLowerCase()));
  const front = comics.map((n) => `@${n}`);
  return withAlwaysTagged([...front, ...left].join(" "));
}
