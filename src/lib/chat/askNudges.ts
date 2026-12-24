/** A producer's "start that part 0.4 seconds earlier" or "extend the final clip by 1 second", read from their own words. */
type Entry = Record<string, unknown>;

const START = /\b(lead[- ]?in|shift the start|start[^\n]*?\b(back|earlier))\b/i;
const AMOUNT = /(?<![:\d.])(\d*\.?\d+)\s*(?:s|secs?|seconds?)\b/i;
const END = /\bextend\b[^\n]*?\b(?:final|last|ending)\b[^\n]*?\bby\s+(\d*\.?\d+)(?:\s*[–—-]\s*(\d*\.?\d+))?\s*(?:s|secs?|seconds?)\b/i;
const TIME = /\b(\d{1,2}):(\d\d)\b/;

export interface Nudge { piece: number; start: number; end: number }

/** Pieces are the video's clips in order, in video seconds. A time on a line names the piece that starts near it. */
export function nudgesFromAsk(ask: string, pieces: { start: number }[]): Nudge[] {
  const found = new Map<number, Nudge>();
  const nudge = (i: number) => found.get(i) ?? found.set(i, { piece: i + 1, start: 0, end: 0 }).get(i)!;
  for (const line of ask.split("\n")) {
    const end = END.exec(line);
    if (end && pieces.length) {
      // A range such as "0.5–1 second" takes its middle.
      nudge(pieces.length - 1).end = (Number(end[1]) + Number(end[2] ?? end[1])) / 2;
      continue;
    }
    const time = TIME.exec(line);
    const amount = START.test(line) ? AMOUNT.exec(line) : null;
    if (!time || !amount || !(Number(amount[1]) <= 3)) continue;
    const at = Number(time[1]) * 60 + Number(time[2]);
    const away = pieces.map((p) => Math.abs(p.start - at));
    const i = away.indexOf(Math.min(...away));
    if (i >= 0 && away[i] <= 1.5) nudge(i).start = Number(amount[1]);
  }
  return [...found.values()].sort((a, b) => a.piece - b.piece);
}

/** With exact amounts given, the app's own steps replace the model's: "finish the sentence" brought cut sentences back. */
export function fixNudges(entries: unknown[], askText: string, pieces: { start: number }[]): unknown[] {
  const nudges = nudgesFromAsk(askText, pieces);
  if (!nudges.length) return entries;
  const others = entries.filter((e) => {
    const type = (e as Entry | null)?.type;
    return type !== "finish_sentence" && type !== "extend_piece";
  });
  return [...nudges.map((n) => ({ type: "extend_piece", ...n })), ...others];
}
