import { describe, it, expect } from "vitest";
import { sectionChoices, swapPiece, Choice, applyChoiceEdits, choiceKey } from "@/lib/coach/sectionChoices";
import { Word, Span } from "@/lib/coach/editPiece";

function makeWords(start: number, end: number, sentence: string): Word[] {
  const texts = sentence.split(" ");
  const duration = end - start;
  const wordDuration = duration / texts.length;
  return texts.map((text, i) => ({
    start: start + i * wordDuration,
    end: start + (i + 1) * wordDuration,
    text,
  }));
}

describe("sectionChoices", () => {
  const s0 = makeWords(0.2, 5.6, "My next recommendation is also focused on odor, but this is going to be specific to litter box odor.");
  const s1 = makeWords(34.4, 43.0, "So this is a 2 .2 pound bag of activated carbon, zeolite and negative ion balls.");
  const s2 = makeWords(65.1, 72.0, "I wasn't sure how well it would work, but within the first day, I was very surprised by the results.");
  const s3 = makeWords(72.0, 77.2, "This little air purifier really works to eliminate the litter box odor.");
  const s4 = makeWords(77.2, 91.7, "So at the time I was using another litter, it really doesn't work all that well, but the purified air completely eradicated the odor in the litter box.");
  const s5 = makeWords(137.7, 153.6, "Overall, if you want an air purifier for the litter box area, then the purified air doesn't seem to have any equal.");
  const s6 = makeWords(153.9, 161.0, "This purifier costs $139 .99 and you have a lifetime guarantee on the fan.");
  const s7 = makeWords(161.0, 165.8, "So if anything goes wrong with the fan, you can contact the company and get it sorted out for free.");

  const allWords = [...s0, ...s1, ...s2, ...s3, ...s4, ...s5, ...s6, ...s7];

  it("Opening (used 72.0-77.2) gives the 65.1 then the 0.2 sentence", () => {
    const used = [{ start: 72.0, end: 77.2 }];
    const choices = sectionChoices(allWords, "Opening", used, 2);
    
    expect(choices.length).toBe(2);
    expect(choices[0].start).toBeCloseTo(65.1);
    expect(choices[0].words).toContain("surprised");
    expect(choices[0].note).toContain("doesn't name the product");
    
    expect(choices[1].start).toBeCloseTo(0.2);
    expect(choices[1].words).toContain("recommendation");
    expect(choices[1].note).toContain("doesn't say it works");
  });

  it("Proof includes a tail beginning 'the purified air completely eradicated'", () => {
    const choices = sectionChoices(allWords, "Proof", [], 5);
    const eradicated = choices.find(c => c.words.includes("eradicated"));
    expect(eradicated).toBeDefined();
    expect(eradicated!.words.startsWith("the purified air completely eradicated")).toBe(true);
    expect(eradicated!.note).toContain("starts mid-sentence");
    expect(eradicated!.note).toContain("claim: promises total removal");
  });

  it("drops unfinished candidates when list has end punctuation", () => {
    // Create a list where one sentence has end punctuation (making hasEndPunctuation true)
    // but the candidate sentence does not end with punctuation.
    const w1 = makeWords(0, 5, "This is a finished sentence.");
    const w2 = makeWords(6, 11, "It eradicates everything but this is the tail");
    const words = [...w1, ...w2];
    
    // w1 ends with period, so hasEndPunctuation is true.
    // w2 matches CLAIM. Tail is "this is the tail".
    // Tail ends with "tail" (no punctuation).
    // It should be dropped.
    const choices = sectionChoices(words, "Proof", [], 5);
    const tail = choices.find(c => c.words.includes("this is the tail"));
    expect(tail).toBeUndefined();
  });

  it("keeps unfinished candidates when list has no end punctuation", () => {
    // Create a list with no end punctuation
    const w1 = makeWords(0, 5, "This is a test sentence");
    const w2 = makeWords(6, 11, "But this part is important");
    const words = [...w1, ...w2];
    
    // CLAIM regex matches "important"? No, CLAIM is /eradicat|any equal/i.
    // Let's use a sentence that triggers CLAIM to generate a tail.
    const w3 = makeWords(0, 5, "It eradicates everything");
    const w4 = makeWords(6, 11, "But the smell is gone");
    const wordsClaim = [...w3, ...w4];
    
    // "It eradicates everything" matches CLAIM.
    // "But" is found. Tail is "the smell is gone".
    // No end punctuation in list.
    const choices = sectionChoices(wordsClaim, "Proof", [], 5);
    const tail = choices.find(c => c.words.includes("smell is gone"));
    expect(tail).toBeDefined();
  });

  it("Ending gives a tail containing 'any equal' then the 'goes wrong' one and never '$139'", () => {
    const choices = sectionChoices(allWords, "Ending", [], 2);
    expect(choices.length).toBe(2);
    
    expect(choices[0].words).toContain("any equal");
    expect(choices[0].note).toContain("starts mid-sentence");
    expect(choices[0].note).toContain("claim: compares with every other purifier");
    
    expect(choices[1].words).toContain("goes wrong");
    expect(choices[1].note).toContain("not a verdict");
    
    expect(choices[0].words).not.toContain("$139");
    expect(choices[1].words).not.toContain("$139");
  });

  it("drops sentences with banned health words", () => {
    const words = makeWords(0, 5, "It fights odor and microorganisms.");
    const choices = sectionChoices(words, "Opening", [], 2);
    expect(choices.length).toBe(0);
  });

  it("drops sentences with extraBanned words", () => {
    const words = makeWords(0, 5, "This is a miracle product.");
    const choicesWithBan = sectionChoices(words, "Opening", [], 2, ["miracle"]);
    expect(choicesWithBan.length).toBe(0);

    const choicesWithoutBan = sectionChoices(words, "Opening", [], 2);
    expect(choicesWithoutBan.length).toBe(1);
    expect(choicesWithoutBan[0].words).toContain("miracle");
  });

  it("Proof prefers past tense over promise", () => {
    const w1 = makeWords(0, 5, "You should notice a difference.");
    const w2 = makeWords(6, 11, "I can't smell it anymore.");
    const words = [...w1, ...w2];
    const choices = sectionChoices(words, "Proof", [], 1);
    expect(choices.length).toBe(1);
    expect(choices[0].words).toContain("can't smell");
  });

  it("drops candidates shorter than 1.5 seconds", () => {
    const words = [...makeWords(0, 0.2, "Well,"), ...makeWords(3, 7, "This is a longer sentence.")];
    const choices = sectionChoices(words, "Opening", [], 2);
    expect(choices.length).toBe(1);
    expect(choices[0].words).toBe("This is a longer sentence.");
  });

  it("groups words into one sentence when gap is 1.6s and last word has punctuation", () => {
    const w1 = makeWords(0, 2, "And now when I use");
    const w2 = makeWords(3.6, 6, "the filter it does not smell.");
    const words = [...w1, ...w2];
    const choices = sectionChoices(words, "Opening", [], 2);
    expect(choices.length).toBe(1);
    expect(choices[0].start).toBeCloseTo(0);
    expect(choices[0].words).toBe("And now when I use the filter it does not smell.");
  });

  it("Proof returns only the first when second has no result", () => {
    const w1 = makeWords(0, 5, "I use the box and it does not smell anymore.");
    const w2 = makeWords(6, 11, "we have three cats.");
    const words = [...w1, ...w2];
    const choices = sectionChoices(words, "Proof", [], 2);
    expect(choices.length).toBe(1);
    expect(choices[0].words).toContain("does not smell");
  });

  it("Proof returns proof line first", () => {
    const w1 = makeWords(0, 5, "we have three cats.");
    const proofLines = [{ start: 6, end: 11, words: "Nobody asks about the box now." }];
    const choices = sectionChoices(w1, "Proof", [], 2, [], proofLines);
    expect(choices.length).toBe(1);
    expect(choices[0].words).toBe("Nobody asks about the box now.");
  });
});

describe("swapPiece", () => {
  it("keeps the label and sorts", () => {
    const pieces = [
      { start: 10, end: 20, words: "first", label: "A" },
      { start: 30, end: 40, words: "second", label: "B" },
    ];
    const choice: Choice = { start: 5, end: 15, words: "new", note: "" };
    
    const result = swapPiece(pieces, 1, choice, false);
    
    expect(result.length).toBe(2);
    expect(result[0].start).toBe(5);
    expect(result[0].words).toBe("new");
    expect(result[0].label).toBe("B"); // Label preserved
    
    expect(result[1].start).toBe(10);
    expect(result[1].words).toBe("first");
    expect(result[1].label).toBe("A");
  });

  it("sets label to Hook when isOpening", () => {
    const pieces = [
      { start: 10, end: 20, words: "first", label: "A" },
    ];
    const choice: Choice = { start: 5, end: 15, words: "new", note: "" };
    
    const result = swapPiece(pieces, 0, choice, true);
    
    expect(result[0].label).toBe("Hook");
  });

  it("keeps cuts from choice", () => {
    const pieces = [
      { start: 10, end: 20, words: "first", label: "A", cuts: [{ start: 12, end: 14 }] },
    ];
    const choice: Choice = { start: 5, end: 15, words: "new", note: "", cuts: [{ start: 6, end: 8 }] };
    
    const result = swapPiece(pieces, 0, choice, false);
    
    expect(result[0].cuts).toEqual([{ start: 6, end: 8 }]);
  });
});

describe("sectionChoices judged edge cases", () => {
  it("judged [] for 'How it works' gives []", () => {
    const words = makeWords(0, 5, "The fan and filter are great.");
    const choices = sectionChoices(words, "How it works", [], 2, [], []);
    expect(choices).toEqual([]);
  });

  it("two judged lines for 'Ending' come back in the given order", () => {
    const words = makeWords(0, 5, "This is a test sentence.");
    const judged = [
      { start: 10, end: 15, words: "Second line." },
      { start: 20, end: 25, words: "First line." },
    ];
    const choices = sectionChoices(words, "Ending", [], 2, [], judged);
    expect(choices.length).toBe(2);
    expect(choices[0].words).toBe("Second line.");
    expect(choices[1].words).toBe("First line.");
  });

  it("with no judged, 'How it works' does not offer 'we have three cats.'", () => {
    const words = makeWords(0, 5, "we have three cats.");
    const choices = sectionChoices(words, "How it works", [], 2);
    const found = choices.find(c => c.words.includes("we have three cats."));
    expect(found).toBeUndefined();
  });
});

describe("sectionChoices Opening uses the pick card's tests", () => {
  it("ranks a line naming a filter and saying it gets rid of the smell above a plain odor line", () => {
    const odor = makeWords(0.2, 5.6, "My next recommendation is also focused on odor, but this is going to be specific to litter box odor.");
    const filter = makeWords(46, 52, "So apparently she got this new type of filter that attaches to the top of the covered litter box, completely gets rid of the smell.");
    const choices = sectionChoices([...odor, ...filter], "Opening", [], 2);
    expect(choices[0].words).toContain("gets rid of");
  });
});

describe("applyChoiceEdits", () => {
  it("applies edits to matching keys and keeps others unchanged", () => {
    const words: Word[] = [
      { start: 0, end: 1, text: "hello" },
      { start: 1, end: 2, text: "world" },
      { start: 2, end: 3, text: "foo" },
      { start: 3, end: 4, text: "bar" },
    ];
    const choices: Choice[] = [
      { start: 0, end: 2, words: "hello world", note: "n1" },
      { start: 2, end: 4, words: "foo bar", note: "n2" },
    ];
    const key1 = choiceKey(choices[0]);
    const edits: Record<string, Span> = {
      [key1]: { start: 0.5, end: 1.5, cuts: [{ start: 1.0, end: 1.2 }] },
    };
    
    const result = applyChoiceEdits(choices, edits, words);
    
    expect(result.length).toBe(2);
    
    // First choice edited
    expect(result[0].key).toBe(key1);
    expect(result[0].start).toBe(0.5);
    expect(result[0].end).toBe(1.5);
    expect(result[0].cuts).toEqual([{ start: 1.0, end: 1.2 }]);
    expect(result[0].words).toBe("hello world");
    expect(result[0].note).toBe("n1");
    
    // Second choice unchanged
    expect(result[1].key).toBe(choiceKey(choices[1]));
    expect(result[1].start).toBe(2);
    expect(result[1].end).toBe(4);
    expect(result[1].words).toBe("foo bar");
    expect(result[1].note).toBe("n2");
    expect(result[1].cuts).toBeUndefined();
  });
});
