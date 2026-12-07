import type { HookMeasures } from "@/lib/coach/hookMeasures";

export type OpeningPattern = "i" | "you" | "question" | "this-is" | "pov" | "other";

export function firstSentence(speech: string): string {
  const trimmed = speech.trim();
  if (trimmed === "") return "";
  let cutIndex = -1;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === "." || ch === "?" || ch === "!") {
      const next = i + 1;
      if (next >= trimmed.length || trimmed[next] === " ") {
        cutIndex = next;
        break;
      }
    }
  }
  const sentence = cutIndex === -1 ? trimmed : trimmed.slice(0, cutIndex);
  const words = sentence.split(/\s+/).filter((w) => w.length > 0);
  if (words.length > 30) {
    return words.slice(0, 30).join(" ");
  }
  return sentence;
}

export function openingPattern(sentence: string): OpeningPattern {
  const lower = sentence.toLowerCase();
  const words = lower.split(/\s+/).filter((w) => w.length > 0);
  const firstWord = words.length > 0 ? words[0].replace(/[.,!?;:]+$/, "") : "";
  const endsWithQuestion = lower.trimEnd().endsWith("?");
  const endsWithPeriod = lower.trimEnd().endsWith(".");
  const wordCount = words.length;

  if (firstWord === "pov" || firstWord === "pov:") return "pov";

  const questionWords = new Set([
    "what", "why", "how", "who", "where", "can", "do", "does", "did",
    "is", "are", "will", "would", "should", "could", "have", "has",
  ]);
  if (
    endsWithQuestion ||
    (questionWords.has(firstWord) && wordCount <= 14 && !endsWithPeriod)
  ) {
    return "question";
  }

  if (firstWord === "you" || firstWord === "your" || firstWord === "you're" || firstWord === "you've") {
    return "you";
  }

  if (firstWord === "i" || firstWord === "i'm" || firstWord === "i've" || firstWord === "i'll" || firstWord === "i'd" || firstWord === "my") {
    return "i";
  }

  if (lower.startsWith("this")) return "this-is";

  return "other";
}

export type OpeningRow = { id: "length" | "pattern" | "title"; label: string; value: string; note: string | null };

export function openingRows(m: HookMeasures): OpeningRow[] {
  const speechBlank = m.openingSpeech.trim() === "";

  // Length row
  let lengthValue: string;
  let lengthNote: string | null;
  if (speechBlank) {
    lengthValue = "needs captions";
    lengthNote = "Turn on captions to measure how long your opening line is.";
  } else {
    const sentence = firstSentence(m.openingSpeech);
    const words = sentence.split(/\s+/).filter((w) => w.length > 0);
    const n = words.length;
    lengthValue = n === 1 ? "1 word" : `${n} words`;
    if (n < 5) {
      lengthNote = "Very short. Fine for a punchy line.";
    } else if (n <= 20) {
      lengthNote = "In the usual range for viral reels (the middle one is 12 words).";
    } else {
      lengthNote = "Longer than most (the middle one is 12 words). Longer hooks travelled as far in the study, so this is fine.";
    }
  }

  // Pattern row
  let patternValue: string;
  let patternNote: string | null;
  if (speechBlank) {
    patternValue = "needs captions";
    patternNote = null;
  } else {
    const sentence = firstSentence(m.openingSpeech);
    const pattern = openingPattern(sentence);
    switch (pattern) {
      case "i":
        patternValue = `Starts with "I" or "my"`;
        patternNote = "The most common way viral hooks begin.";
        break;
      case "you":
        patternValue = `Speaks to "you"`;
        patternNote = "Lines aimed straight at one person were 7% of viral hooks (about 15 times followers).";
        break;
      case "question":
        patternValue = "Asks a question";
        patternNote = "Questions were 15% of viral hooks and travelled about 25 times followers.";
        break;
      case "this-is":
        patternValue = `Starts with "this"`;
        patternNote = "Another common opener in viral hooks.";
        break;
      case "pov":
        patternValue = "POV";
        patternNote = "POV hooks were 2% of viral hooks (about 20 times followers).";
        break;
      default:
        patternValue = "Another way";
        patternNote = null;
    }
  }

  // Title row
  let titleValue: string;
  let titleNote: string | null;
  if (m.firstOverlayAt === null) {
    titleValue = "No separate title";
    titleNote = "In viral reels, a separate on-screen title travelled furthest.";
  } else {
    const t = m.firstOverlayAt.toFixed(1);
    titleValue = `Title at ${t} s`;
    if (m.firstOverlayAt > 3) {
      titleNote = "It comes late: viewers decide in about a second and a half.";
    } else {
      titleNote = "Separate titles travelled furthest in viral reels.";
    }
  }

  return [
    { id: "length", label: "Hook length", value: lengthValue, note: lengthNote },
    { id: "pattern", label: "How it starts", value: patternValue, note: patternNote },
    { id: "title", label: "Separate title", value: titleValue, note: titleNote },
  ];
}
