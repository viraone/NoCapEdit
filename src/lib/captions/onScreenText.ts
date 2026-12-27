// Decide whether a video already has subtitles burned into its picture by comparing words READ from a few
// frames with words SPOKEN at those moments. Pure: no DOM, no imports.

export interface HeardMoment { time: number; heard: string }

interface Cue { start: number; end: number; text: string; words?: { text: string; start: number; end: number }[] }

/** Pick at most `count` cues spread evenly over the list (first and last included), never the same cue twice. */
export function pickSampleMoments(cues: Cue[], count = 8): HeardMoment[] {
  const valid = cues.filter((c) => c.text.trim() !== "");
  if (valid.length === 0 || count <= 0) return [];
  const n = Math.min(count, valid.length);
  const picked: Cue[] = [];
  for (let i = 0; i < n; i++) {
    const idx = n === 1 ? 0 : Math.round((i * (valid.length - 1)) / (n - 1));
    const cue = valid[idx];
    if (!picked.includes(cue)) picked.push(cue);
  }
  const moments = picked.map((cue) => {
    let time: number;
    if (cue.words && cue.words.length > 0) {
      const mid = cue.words[Math.floor(cue.words.length / 2)];
      time = (mid.start + mid.end) / 2;
    } else {
      time = (cue.start + cue.end) / 2;
    }
    const heard = valid
      .filter((c) => c.text.trim() !== "" && c.start <= time + 1.5 && c.end >= time - 1.5)
      .map((c) => c.text.trim())
      .join(" ");
    return { time, heard };
  });
  moments.sort((a, b) => a.time - b.time);
  return moments;
}

export interface ReadFrame { heard: string; seen: string }
export type ScanVerdict = "yes" | "unsure" | "no";

/** Lowercase, drop apostrophes, split on non-letter/digit (Unicode aware), keep words of 3+ chars. */
function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/['’]/g, "")
    .split(/[^\p{L}\p{N}]+/gu)
    .filter((w) => w.length >= 3);
}

/** True when `a` and `b` differ by one substitution, insertion or deletion. */
function oneEdit(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
  if (a.length > b.length) return a.slice(i + 1) === b.slice(i);
  return b.slice(i + 1) === a.slice(i);
}

/** Match a heard word in a frame: exact read, or (5+ chars) one edit away from a read word. */
function matched(heardWord: string, seenWords: Set<string>): boolean {
  if (seenWords.has(heardWord)) return true;
  if (heardWord.length >= 5) {
    for (const s of seenWords) {
      if (oneEdit(heardWord, s)) return true;
    }
  }
  return false;
}

/** Shared scenery filter: words appearing in >=70% of the seen sets are considered fixed scenery. */
function sceneryWords(seenSets: Set<string>[]): Set<string> {
  if (seenSets.length < 4) return new Set();
  const counts = new Map<string, number>();
  for (const set of seenSets) {
    for (const w of set) counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  const threshold = Math.ceil(seenSets.length * 0.7);
  return new Set([...counts.entries()].filter(([, c]) => c >= threshold).map(([w]) => w));
}

/** Verdict on whether subtitles are burned in, from frames of read vs seen words. */
export function judgeOnScreenText(frames: ReadFrame[]): ScanVerdict {
  if (frames.length === 0) return "no";

  // Per-frame word sets.
  const seenSets = frames.map((f) => new Set(words(f.seen)));

  // Fixed scenery: with 4+ frames, a word read in 70%+ of them never counts.
  const scenery = sceneryWords(seenSets);

  let hits = 0;
  const allMatched = new Set<string>();

  for (let i = 0; i < frames.length; i++) {
    const heardWords = words(frames[i].heard);
    const seen = seenSets[i];
    const frameMatched = new Set<string>();
    for (const hw of heardWords) {
      if (scenery.has(hw)) continue;
      if (matched(hw, seen)) frameMatched.add(hw);
    }
    if (frameMatched.size === 0) continue;
    // Hit: 2+ different matched words, or 1 matched word of 4+ chars.
    const isHit =
      frameMatched.size >= 2 ||
      (frameMatched.size === 1 && [...frameMatched][0].length >= 4);
    if (isHit) {
      hits++;
      for (const w of frameMatched) allMatched.add(w);
    }
  }

  if (hits >= 3 && hits >= frames.length / 2 && allMatched.size >= 4) return "yes";
  if (hits >= 2 && allMatched.size >= 3) return "unsure";
  return "no";
}

/** Pick evenly spaced timeline moments for a cue-free video. */
export function pickTimelineMoments(durationSeconds: number, count = 6): HeardMoment[] {
  if (durationSeconds < 3 || count <= 0) return [];
  const start = 0.12 * durationSeconds;
  const end = 0.88 * durationSeconds;
  const moments: HeardMoment[] = [];
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? start : start + (i * (end - start)) / (count - 1);
    moments.push({ time: t, heard: "" });
  }
  return moments;
}

/** Verdict for cue-free pre-made videos by detecting changing non-scenery words across frames. */
export function judgeChangingSubtitles(frames: ReadFrame[]): ScanVerdict {
  if (frames.length === 0) return "no";
  const seenSets = frames.map((f) => new Set(words(f.seen)));
  const scenery = sceneryWords(seenSets);
  let hits = 0;
  const allChanging = new Set<string>();
  for (const seen of seenSets) {
    const nonScenery = [...seen].filter((w) => !scenery.has(w));
    if (nonScenery.length >= 2) {
      hits++;
      for (const w of nonScenery) allChanging.add(w);
    }
  }
  if (hits >= 3 && hits >= frames.length / 2 && allChanging.size >= 6) return "yes";
  if (hits >= 2 && allChanging.size >= 4) return "unsure";
  return "no";
}
