import { clipListFromAsk, exactProducerWords } from "@/lib/chat/clipList";

export function asksToMute(askText: string): boolean {
  const lines = askText.split("\n");
  for (const line of lines) {
    const lower = line.toLowerCase();
    if (/\bdo\s*n[o']?t\s+mute\b/.test(lower) || /\bdon['’]?t\s+mute\b/.test(lower)) {
      continue;
    }
    const hasMute = /\bmute\b|\bmuted\b/.test(lower) && !/\bunmute\b/.test(lower);
    if (!hasMute) {
      continue;
    }
    const hasAudio = /\baudio\b|\bsound\b/.test(lower);
    if (!hasAudio) {
      continue;
    }
    const hasSource = /\boriginal\b|\bvideo\b|\bclip\b|\bfootage\b/.test(lower);
    if (hasSource) {
      return true;
    }
  }
  return false;
}

export function forbidsCaptions(askText: string): boolean {
  const lines = askText.split("\n");
  const re = /\b(do\s*not|don['’]?t|no)\b(?:\s+(?:run|generate|add|make|create|use|any))?(?:\s+(?:auto-|auto|automatic|speech))?\s+(?:captions?|speech-to-text|transcri)/i;
  for (const line of lines) {
    if (re.test(line)) {
      return true;
    }
  }
  return false;
}

export function asksPlainWhiteText(askText: string): boolean {
  const lower = askText.toLowerCase();
  if (/\bbanner\b/.test(lower) || /\bsticker\b/.test(lower)) {
    return false;
  }
  const lines = askText.split("\n");
  for (const line of lines) {
    if (/\bwhite\b.{0,40}?\btext\b/i.test(line)) {
      return true;
    }
  }
  return false;
}

export function askedSpeed(askText: string): number | null {
  const lines = askText.split("\n");
  for (const line of lines) {
    const lower = line.toLowerCase();
    if (
      lower.includes("don't speed") ||
      lower.includes("do not speed") ||
      lower.includes("no speed")
    ) {
      continue;
    }
    if (!/\bspeed\b/i.test(line)) {
      continue;
    }
    const match = line.match(/(\d+(?:\.\d+)?)\s*[x×]/i);
    if (!match) {
      continue;
    }
    const n = parseFloat(match[1]);
    if (n >= 0.5 && n <= 4 && n !== 1) {
      return n;
    }
  }
  return null;
}

function quotedWordLines(askText: string, words: string): string[] {
  const needle = words.trim().toLowerCase();
  if (needle.length === 0) {
    return [];
  }
  const lines: string[] = [];
  for (const line of askText.split("\n")) {
    const re = /["“]([^"”]+)["”]/g;
    let match: RegExpExecArray | null;
    while ((match = re.exec(line)) !== null) {
      if (match[1].toLowerCase().includes(needle)) {
        lines.push(line);
        break;
      }
    }
  }
  return lines;
}

function isObjectWithTypedType(entry: unknown): entry is Record<string, unknown> & { type: string } {
  return (
    typeof entry === "object" &&
    entry !== null &&
    typeof (entry as Record<string, unknown>).type === "string"
  );
}

/** A message taking something back must never have it added again by the app. */
const backingOut = (text: string): boolean => /\b(undo|revert|put (it|that) back|too (fast|slow)|why)\b/i.test(text);

export function fixFromAsk(entries: readonly unknown[], askText: string): unknown[] {
  const result = entries.map((entry) => entry);

  if (askText.length === 0) {
    return result;
  }

  // 1. Exact producer words for add_text entries
  for (let i = 0; i < result.length; i++) {
    const entry = result[i];
    if (isObjectWithTypedType(entry) && entry.type === "add_text" && typeof entry.words === "string") {
      const newWords = exactProducerWords(entry.words, askText);
      if (newWords !== entry.words) {
        result[i] = { ...entry, words: newWords };
      }
    }
  }

  // 2. Clip label matching for add_text entries
  const clips = clipListFromAsk(askText);
  if (clips.length > 0) {
    for (let i = 0; i < result.length; i++) {
      const entry = result[i];
      if (!isObjectWithTypedType(entry) || entry.type !== "add_text") {
        continue;
      }
      if (typeof entry.words !== "string") {
        continue;
      }
      const wordsLower = entry.words.trim().toLowerCase();
      for (const clip of clips) {
        if (clip.label === null) {
          continue;
        }
        const labelLower = clip.label.trim().toLowerCase();
        if (wordsLower === labelLower) {
          const firstRange = clip.ranges[0];
          const lastRange = clip.ranges[clip.ranges.length - 1];
          const copy = { ...entry } as Record<string, unknown>;
          copy.on_from = firstRange.from;
          copy.on_to = lastRange.to;
          delete copy.from;
          delete copy.to;
          result[i] = copy;
          break;
        }
      }
    }
  }

  // 2b. Quoted lines that name a Clip or say small
  for (let i = 0; i < result.length; i++) {
    const entry = result[i];
    if (!isObjectWithTypedType(entry) || entry.type !== "add_text") {
      continue;
    }
    if (typeof entry.words !== "string") {
      continue;
    }
    const lines = quotedWordLines(askText, entry.words);
    if (lines.length === 0) {
      continue;
    }
    const copy = { ...entry } as Record<string, unknown>;
    let changed = false;

    if (copy.on_from === undefined || copy.on_from === null) {
      for (const line of lines) {
        const match = line.match(/\bClip\s+(\d+)\b/i);
        if (!match) {
          continue;
        }
        const clip = clips.find((c) => c.n === parseInt(match[1], 10));
        if (!clip) {
          continue;
        }
        copy.on_from = clip.ranges[0].from;
        copy.on_to = clip.ranges[clip.ranges.length - 1].to;
        delete copy.from;
        delete copy.to;
        changed = true;
        break;
      }
    }

    if (lines.some((line) => /\bsmall\b/i.test(line))) {
      if (copy.size !== "small") {
        copy.size = "small";
        changed = true;
      }
    }

    if (changed) {
      result[i] = copy;
    }
  }

  // 3. Piece volume for mute
  if (!backingOut(askText) && asksToMute(askText)) {
    const hasPieceVolume = result.some(
      (entry) => isObjectWithTypedType(entry) && entry.type === "piece_volume"
    );
    if (!hasPieceVolume) {
      result.push({ type: "piece_volume", percent: 0 });
    }
  }

  // 4. Remove captions if forbidden
  if (forbidsCaptions(askText)) {
    for (let i = result.length - 1; i >= 0; i--) {
      const entry = result[i];
      if (isObjectWithTypedType(entry) && entry.type === "make_captions") {
        result.splice(i, 1);
      }
    }
  }

  // 5. Plain white text style change
  if (asksPlainWhiteText(askText)) {
    for (let i = 0; i < result.length; i++) {
      const entry = result[i];
      if (
        isObjectWithTypedType(entry) &&
        entry.type === "add_text" &&
        entry.style === "banner"
      ) {
        result[i] = { ...entry, style: "title" };
      }
    }
  }

  // 6. Playback speed
  const speed = backingOut(askText) ? null : askedSpeed(askText);
  if (speed !== null) {
    const hasSpeed = result.some(
      (entry) => isObjectWithTypedType(entry) && entry.type === "speed"
    );
    if (!hasSpeed) {
      result.push({ type: "speed", speed });
    }
  }

  return result;
}
