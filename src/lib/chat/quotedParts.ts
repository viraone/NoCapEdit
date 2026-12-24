/** Parts the producer listed with rough times AND the words said there: the words decide the cut. */
export interface QuotedPart { from: number; to: number; quote: string }
export interface SpokenWord { text: string; start: number; end: number }

const LINE = /\((\d{1,2}):(\d\d)\s*[-–—]\s*(\d{1,2}):(\d\d)\)([^"“]*)["“]([^"”]+)["”]/;
/** Only a quote that says where to start or cut marks a part; a quoted overlay text does not. */
const KEEPS = /\b(start|begin|keep|cut cleanly to|cut to)\b/i;

/** Lines such as `Clip 1 (00:32–00:49): Start cleanly on "This is a bag."` */
export function quotedPartsFromAsk(ask: string): QuotedPart[] {
  return ask.split("\n").flatMap((line) => {
    const m = LINE.exec(line);
    return m && KEEPS.test(m[5]) ? [{ from: +m[1] * 60 + +m[2], to: +m[3] * 60 + +m[4], quote: m[6] }] : [];
  });
}

/** Heard word ends run a little late: a longer tail lets the start of the next sentence in. */
const TAIL = 0.08;

const norm = (w: string) => w.toLowerCase().replace(/[^a-z0-9]/g, "").replace("purrified", "purified");

/** How many of `want` are met in order in `got`; a word or two may be heard differently. */
function met(want: string[], got: string[]): number {
  let next = 0;
  let score = 0;
  for (const g of got) {
    const hit = want.slice(next, next + 3).indexOf(g);
    if (hit >= 0) { score++; next += hit + 1; }
  }
  return score;
}

/** The index scoring highest (at least `need`), the nearest to the listed time on a tie. */
function best(n: number, need: number, score: (i: number) => number, away: (i: number) => number): number {
  let at = -1;
  for (let i = 0; i < n; i++) {
    const s = score(i);
    if (s < need) continue;
    if (at < 0 || s > score(at) || (s === score(at) && away(i) < away(at))) at = i;
  }
  return at;
}

export function snapToQuote(part: QuotedPart, words: SpokenWord[]) {
  const q = part.quote.split(/\s+/).map(norm).filter(Boolean);
  const heard = words.map((w) => norm(w.text));
  const head = q.slice(0, 6);
  const tail = q.slice(-6).reverse();
  const fromAway = (k: number) => Math.abs(words[k].start - part.from);
  const i = best(words.length, Math.max(1, Math.min(4, head.length)),
    (k) => (heard[k] === head[0] && fromAway(k) <= 15 ? met(head, heard.slice(k, k + 10)) : 0), fromAway);
  const from = i < 0 ? part.from : Math.max(words[i].start - 0.05, words[i - 1]?.end ?? 0, 0);
  // The end is taken from the quote only when the quote is at least a whole sentence.
  const whole = q.length >= 8 && /[.?!]$/.test(part.quote.trim());
  const toAway = (k: number) => Math.abs(words[k].end - part.to);
  const j = !whole ? -1 : best(words.length, Math.min(4, tail.length),
    (k) => (heard[k] === tail[0] && toAway(k) <= 20 && words[k].end > from ? met(tail, heard.slice(Math.max(0, k - 9), k + 1).reverse()) : 0), toAway);
  const to = j < 0 ? part.to : Math.min(words[j].end + TAIL, words[j + 1]?.start ?? words[j].end + TAIL);
  if (to <= from) return { from: part.from, to: part.to, startFound: false, endFound: false };
  return { from: Math.round(from * 100) / 100, to: Math.round(to * 100) / 100, startFound: i >= 0, endFound: j >= 0 };
}
