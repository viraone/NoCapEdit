import { describe, expect, it } from "vitest";
import { quotedInAsk, withProducerWords } from "@/lib/chat/producerQuotes";

const ASK =
  'Clean up the cut points: 1. Trim the very beginning so it starts cleanly on "I just noticed it started to smell like cat pee down here" and cut right after "I was like, what?" 3. Trim the start of the third clip so it starts cleanly on "It does not smell like cats in here." 4. Trim the start of the fourth clip so it starts cleanly on "I just didn\'t have any on hand" 5. Fix two caption typos: change "peat" to "cat pee" at 0:03.';

const CAPTIONS =
  "with it However, I just noticed it started to smell like peat down here and I was like what have they Geez smells catty in here. It does not smell like cats in here. My sprinkler guy comes of course, but I just didn't have any on hand. I kind of forgot";

function normalizeWord(word: string): string {
  return word
    .toLowerCase()
    .replace(/[^a-z0-9']/g, "")
    .replace(/’/g, "'");
}

function captionWords(): string[] {
  return CAPTIONS.split(/\s+/)
    .map(normalizeWord)
    .filter((w) => w.length > 0);
}

function makeFound(): (phrase: string) => boolean {
  const words = captionWords();
  return (phrase: string): boolean => {
    const target = phrase
      .split(/\s+/)
      .map(normalizeWord)
      .filter((w) => w.length > 0);
    if (target.length === 0) {
      return false;
    }
    for (let i = 0; i + target.length <= words.length; i += 1) {
      let ok = true;
      for (let j = 0; j < target.length; j += 1) {
        if (words[i + j] !== target[j]) {
          ok = false;
          break;
        }
      }
      if (ok) {
        return true;
      }
    }
    return false;
  };
}

const found = makeFound();

describe("quotedInAsk", () => {
  it("extracts 5 phrases with 2+ words in order", () => {
    const quotes = quotedInAsk(ASK);
    expect(quotes).toHaveLength(5);
    expect(quotes.map((q) => q.text)).toEqual([
      "I just noticed it started to smell like cat pee down here",
      "I was like, what?",
      "It does not smell like cats in here.",
      "I just didn't have any on hand",
      "cat pee",
    ]);
    expect(quotes[1].before).toContain("cut right after");
  });
});

describe("withProducerWords", () => {
  it("b: dropped first word is corrected to longest found start run", () => {
    const entries = [{ type: "trim_to_words", start_on: "just noticed it started" }];
    const result = withProducerWords(entries, ASK, found) as Record<string, unknown>[];
    expect(result[0].start_on).toBe("I just noticed it started to smell like");
  });

  it("c: one caption line too early is corrected", () => {
    const entries = [
      { type: "trim_to_words", start_on: "course, but I just didn't have any on" },
    ];
    const result = withProducerWords(entries, ASK, found) as Record<string, unknown>[];
    expect(result[0].start_on).toBe("I just didn't have any on hand");
  });

  it("d: end_after is corrected to longest found end run", () => {
    const entries = [{ type: "trim_to_words", end_after: "was like what have" }];
    const result = withProducerWords(entries, ASK, found) as Record<string, unknown>[];
    expect(result[0].end_after).toBe("I was like, what?");
    // One shared word is not enough to say which quote was meant.
    const weak = withProducerWords(
      [{ type: "trim_to_words", end_after: "what have they" }, { type: "trim_to_words", start_on: "I kind of forgot" }],
      ASK,
      found,
    ) as Record<string, unknown>[];
    expect(weak[0].end_after).toBe("what have they");
    expect(weak[1].start_on).toBe("I kind of forgot");
  });

  it("e: unasked end is deleted when before lacks after/end/finish", () => {
    const entries = [
      { type: "trim_to_words", start_on: "It does not smell", end_after: "in here." },
    ];
    const result = withProducerWords(entries, ASK, found) as Record<string, unknown>[];
    expect(result[0].start_on).toBe("It does not smell like cats in here.");
    expect("end_after" in result[0]).toBe(false);
  });

  it("f: asked end keeps end_after and deletes start_on", () => {
    const ask = 'Cut the clip right after "I was like, what?"';
    const entries = [
      { type: "trim_to_words", start_on: "I was like", end_after: "like what" },
    ];
    const result = withProducerWords(entries, ask, found) as Record<string, unknown>[];
    expect(result[0].end_after).toBe("I was like, what?");
    expect("start_on" in result[0]).toBe(false);
  });

  it("g: start and end from two different quotes are both kept and corrected", () => {
    const entries = [
      { type: "trim_to_words", start_on: "just noticed it started", end_after: "was like what" },
    ];
    const result = withProducerWords(entries, ASK, found) as Record<string, unknown>[];
    expect(result[0].start_on).toBe("I just noticed it started to smell like");
    expect(result[0].end_after).toBe("I was like, what?");
  });

  it("h: unmatched phrase stays; other entries returned as same objects; no-quote ask returns same objects; at is kept", () => {
    const other = { type: "other", value: 1 };
    const nullEntry = null;
    const entries = [
      { type: "trim_to_words", start_on: "my sprinkler guy comes" },
      other,
      nullEntry,
    ];
    const result = withProducerWords(entries, ASK, found);
    const first = result[0] as Record<string, unknown>;
    expect(first.start_on).toBe("my sprinkler guy comes");
    expect(result[1]).toBe(other);
    expect(result[2]).toBe(nullEntry);

    const noQuoteAsk = "no quotes here";
    const entry = { type: "trim_to_words", start_on: "anything" };
    const result2 = withProducerWords([entry], noQuoteAsk, found);
    expect(result2[0]).toBe(entry);

    const withAt = { type: "trim_to_words", start_on: "just noticed it started", at: 5 };
    const result3 = withProducerWords([withAt], ASK, found) as Record<string, unknown>[];
    expect(result3[0].at).toBe(5);
    expect(result3[0].start_on).toBe("I just noticed it started to smell like");
  });

  it("words said at the same place pick the quote", () => {
    const words = captionWords();
    const phrasePlace = (phrase: string): [number, number] | null => {
      const target = phrase
        .split(/\s+/)
        .map(normalizeWord)
        .filter((w) => w.length > 0);
      if (target.length === 0) {
        return null;
      }
      for (let i = 0; i + target.length <= words.length; i += 1) {
        let ok = true;
        for (let j = 0; j < target.length; j += 1) {
          if (words[i + j] !== target[j]) {
            ok = false;
            break;
          }
        }
        if (ok) {
          return [i, i + target.length - 1];
        }
      }
      return null;
    };
    const overlaps = (a: string, b: string): boolean => {
      const pa = phrasePlace(a);
      const pb = phrasePlace(b);
      if (pa === null || pb === null) {
        return false;
      }
      return pa[0] <= pb[1] && pb[0] <= pa[1];
    };

    const withOverlaps = withProducerWords(
      [{ type: "trim_to_words", end_after: "what have they" }],
      ASK,
      found,
      overlaps,
    ) as Record<string, unknown>[];
    expect(withOverlaps[0].end_after).toBe("I was like, what?");

    const withoutOverlaps = withProducerWords(
      [{ type: "trim_to_words", end_after: "what have they" }],
      ASK,
      found,
    ) as Record<string, unknown>[];
    expect(withoutOverlaps[0].end_after).toBe("what have they");

    const forgot = withProducerWords(
      [{ type: "trim_to_words", start_on: "I kind of forgot" }],
      ASK,
      found,
      overlaps,
    ) as Record<string, unknown>[];
    expect(forgot[0].start_on).toBe("I kind of forgot");

    const course = withProducerWords(
      [{ type: "trim_to_words", start_on: "course, but I just" }],
      ASK,
      found,
      overlaps,
    ) as Record<string, unknown>[];
    expect(course[0].start_on).toBe("I just didn't have any on hand");
  });
});
