import { quotedPartsFromAsk, type QuotedPart } from "@/lib/chat/quotedParts";

type Entry = Record<string, unknown>;

const SPELL = /\bspell\s+["“]([^"”]+)["”]\s*\(never\s+["“]([^"”]+)["”]/gi;
const LAST = /\b(?:final|last)\s+(\d{1,2})\s+seconds\b[^"“\n]*["“]([^"”\n]+)["”]/gi;
const LAST_AFTER = /["“]([^"”\n]+)["”][^"“\n.;]*\b(?:final|last)\s+(\d{1,2})\s+seconds\b/gi;

// A "final N seconds" line that asks for words ON the video, not for something to be cut there.
const SHOWN = /\b(cta|text|title|end ?card|on[- ]screen)\b/i;
const CUTTING = /\b(cut|remove|trim|delete|mute)\b/i;

// "a clean 1-second fade-out", "fading out smoothly over the final 1 second".
const FADE_OUT = /\b(\d(?:\.\d)?)[- ]?second fade[- ]?out\b|\bfad(?:e|es|ing)[- ]?out\b[^.\n]{0,30}?\b(?:final|last)\s+(\d(?:\.\d)?)\s*seconds?\b/i;

const SMALL_CAPTIONS = /\bcaptions\s*:\s*small\b|\bsmall\b[^.\n]{0,20}\bcaptions\b/i;

const bare = (s: unknown) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const sec = (v: unknown) =>
  typeof v === "number" ? v : String(v ?? "").split(":").reduce((sum, p) => sum * 60 + Number(p), 0);
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Gives each kept part the words the producer quoted for it, so the cut lands on those words. */
function withQuotes(entry: Entry, parts: QuotedPart[]): Entry {
  if (entry.type !== "keep_time" || !Array.isArray(entry.keep)) return entry;
  const keep = (entry.keep as Entry[]).map((item) => {
    const shared = (p: QuotedPart) => Math.min(p.to, sec(item?.to)) - Math.max(p.from, sec(item?.from));
    const part = parts.reduce((a, b) => (shared(b) > shared(a) ? b : a));
    return shared(part) > 0 ? { ...item, quote: part.quote } : item;
  });
  return { ...entry, keep };
}

/** What the producer wrote word for word (words to cut on, a spelling, "final 4 seconds") beats the model's guess. */
export function fixFromQuotes(entries: unknown[], askText: string): unknown[] {
  let list = entries.map((e) => (e && typeof e === "object" ? (e as Entry) : {}));
  const has = (type: string) => list.some((e) => e.type === type);

  const parts = quotedPartsFromAsk(askText);
  if (parts.length) {
    // The parts are the whole cut. On top of it, "start the clip on …" trims the VIDEO's start (which threw
    // away the first part), and "finish this sentence" brings back what was left out.
    list = list.filter((e) => e.type !== "finish_sentence" && e.type !== "trim_to_words").map((e) => withQuotes(e, parts));
    if (parts.length > 1 && !has("keep_time") && !has("keep_parts")) {
      list.push({ type: "keep_time", keep: parts.map((p) => ({ from: clock(p.from), to: clock(p.to), quote: p.quote })) });
    }
  }

  for (const [, right, wrong] of askText.matchAll(SPELL)) {
    if (!list.some((e) => (e.type === "respell" || e.type === "fix_spelling") && bare(e.from) === bare(wrong))) {
      list.push({ type: "respell", from: wrong, to: right });
    }
  }

  if (SMALL_CAPTIONS.test(askText) && !has("caption_size")) list.push({ type: "caption_size", size: "small" });

  // Cutting on words leaves a caption's first word on its own, or starting small: tidy them after the cut.
  if (parts.length && !has("tidy_captions")) list.push({ type: "tidy_captions" });

  // Music asked for with a fade: the model sometimes sends the music and forgets the fade.
  const fade = FADE_OUT.exec(askText);
  if (fade && has("add_music") && !has("music_fade")) list.push({ type: "music_fade", out: Number(fade[1] ?? fade[2]) });

  for (const match of askText.matchAll(LAST)) {
    const [, seconds, words] = match;
    list = list.map((e) => (e.type === "add_text" && bare(e.words) === bare(words) ? { ...e, last: Number(seconds) } : e));
    // The model sometimes leaves the end card out altogether ("I can't count the final seconds"): the app can.
    const line = askText.slice(askText.lastIndexOf("\n", match.index) + 1).split("\n")[0];
    const there = list.some((e) => /^add_(text|title)$/.test(String(e.type)) && bare(e.words ?? e.text).includes(bare(words)));
    if (!there && SHOWN.test(line) && !CUTTING.test(line)) {
      const where = /\bbottom\b/i.test(line) ? "bottom" : "top";
      list.push({ type: "add_text", words, from: "0:00", to: clock(Number(seconds)), where, last: Number(seconds) });
    }
  }

  for (const match of askText.matchAll(LAST_AFTER)) {
    const [, words, seconds] = match;
    list = list.map((e) => (e.type === "add_text" && bare(e.words) === bare(words) ? { ...e, last: Number(seconds) } : e));
  }

  return list;
}
