import type { CaptionCue } from "@/lib/models/project";

function upperFirst(s: string): string {
  if (!s) return s;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function joinDecimalWords(words: CaptionCue["words"]): CaptionCue["words"] {
  if (!words) return words;
  const out: NonNullable<CaptionCue["words"]> = [];
  for (const w of words) {
    const prev = out[out.length - 1];
    if (prev && /^\.\d/.test(w.text) && /\d$/.test(prev.text)) {
      out[out.length - 1] = {
        text: prev.text + w.text,
        start: prev.start,
        end: w.end,
      };
    } else {
      out.push({ ...w });
    }
  }
  return out;
}

function pass1(cues: CaptionCue[]): CaptionCue[] {
  const mapped = cues.map((c) => {
    if (c.words) {
      const words = joinDecimalWords(c.words);
      const text = words!.map((w) => w.text).join(" ");
      return { ...c, words, text };
    }
    return { ...c, text: c.text.replace(/(\d) (\.\d)/g, "$1$2") };
  });

  const out: CaptionCue[] = [];
  for (let i = 0; i < mapped.length; i++) {
    const c = mapped[i];
    const next = mapped[i + 1];
    if (
      c.words &&
      c.words.length > 0 &&
      next &&
      next.words &&
      next.words.length > 0 &&
      /\d$/.test(c.words[c.words.length - 1].text) &&
      /^\.\d/.test(next.words[0].text)
    ) {
      const lastWord = c.words[c.words.length - 1];
      const firstWord = next.words[0];
      const newLastWord = {
        text: lastWord.text + firstWord.text,
        start: lastWord.start,
        end: firstWord.end,
      };
      const newCWords = [...c.words.slice(0, -1), newLastWord];
      const newCText = newCWords.map((w) => w.text).join(" ");
      const newC: CaptionCue = {
        ...c,
        words: newCWords,
        text: newCText,
        end: firstWord.end,
      };
      out.push(newC);

      const remainingWords = next.words.slice(1);
      if (remainingWords.length > 0) {
        const newBText = remainingWords.map((w) => w.text).join(" ");
        const newB: CaptionCue = {
          ...next,
          words: remainingWords,
          text: newBText,
          start: remainingWords[0].start,
        };
        out.push(newB);
      }
      i++;
    } else {
      out.push(c);
    }
  }
  return out;
}

function pass2(cues: CaptionCue[]): CaptionCue[] {
  const out: CaptionCue[] = [];
  for (let i = 0; i < cues.length; i++) {
    const c = cues[i];
    const next = cues[i + 1];
    const short = c.end - c.start < 0.35;
    const endsPunct = /[.?!]$/.test(c.text.trim());
    if (short && !endsPunct && next && next.start - c.end < 0.1) {
      const merged: CaptionCue = {
        ...next,
        start: c.start,
        text: c.text + " " + next.text,
      };
      if (c.words && next.words) {
        merged.words = [...c.words, ...next.words];
      } else {
        delete merged.words;
      }
      out.push(merged);
      i++;
    } else {
      out.push(c);
    }
  }
  return out;
}

function pass3(cues: CaptionCue[]): CaptionCue[] {
  let cap = true;
  return cues.map((c) => {
    let words = c.words;
    if (words) {
      words = words.map((w) => {
        const t = cap ? upperFirst(w.text) : w.text;
        cap = /[.?!]$/.test(w.text);
        return { ...w, text: t };
      });
    }
    const text = words
      ? words.map((w) => w.text).join(" ")
      : cap
      ? upperFirst(c.text)
      : c.text;
    if (!words) {
      cap = /[.?!]$/.test(c.text.trim());
    }
    return { ...c, words, text };
  });
}

export function tidyCues(cues: CaptionCue[]): CaptionCue[] {
  return pass3(pass2(pass1(cues)));
}
