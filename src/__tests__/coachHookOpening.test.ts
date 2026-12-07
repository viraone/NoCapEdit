import { describe, expect, it } from "vitest";
import { firstSentence, openingPattern, openingRows } from "@/lib/coach/hookOpening";
import type { HookMeasures } from "@/lib/coach/hookMeasures";

function makeMeasures(overrides: Partial<HookMeasures> = {}): HookMeasures {
  return {
    stillSeconds: 0,
    cutsInFirst3: 0,
    hasCaptions: true,
    firstWordAt: 0.4,
    firstTextAt: 0.2,
    openingText: "",
    laughsChecked: false,
    firstLaughAt: null,
    facesChecked: true,
    firstFaceAt: 0.5,
    firstSmallFaceAt: null,
    openingLoudness: 100,
    openingSpeech: "",
    firstOverlayAt: null,
    firstLoudAt: null,
    ...overrides,
  };
}

describe("openingPattern", () => {
  it("detects i pattern", () => {
    expect(openingPattern("I went on a date today.")).toBe("i");
  });

  it("detects question pattern", () => {
    expect(openingPattern("Is that your wife?")).toBe("question");
  });

  it("detects you pattern", () => {
    expect(openingPattern("You in the green shirt.")).toBe("you");
  });

  it("detects i pattern with my", () => {
    expect(openingPattern("My wife told me something.")).toBe("i");
  });

  it("returns other for how ending with period", () => {
    expect(openingPattern("How I met my wife.")).toBe("other");
  });

  it("detects pov pattern", () => {
    expect(openingPattern("POV: you are a comedian")).toBe("pov");
  });

  it("detects this-is pattern", () => {
    expect(openingPattern("This is how it sounds.")).toBe("this-is");
  });

  it("detects question with can", () => {
    expect(openingPattern("Can you do an American accent?")).toBe("question");
  });

  it("returns other for stand-up is hard", () => {
    expect(openingPattern("Stand-up is hard.")).toBe("other");
  });
});

describe("firstSentence", () => {
  it("cuts after first sentence-ending punctuation followed by space", () => {
    expect(firstSentence("I went on a date today. It was bad.")).toBe("I went on a date today.");
  });

  it("keeps at most 30 words when no punctuation", () => {
    const words = Array.from({ length: 40 }, (_, i) => `word${i}`);
    const input = words.join(" ");
    const result = firstSentence(input);
    const resultWords = result.split(/\s+/).filter((w) => w.length > 0);
    expect(resultWords.length).toBe(30);
  });

  it("returns empty string for empty input", () => {
    expect(firstSentence("")).toBe("");
  });
});

describe("openingRows", () => {
  it("returns needs captions for blank speech", () => {
    const m = makeMeasures({ openingSpeech: "", firstOverlayAt: null });
    const rows = openingRows(m);
    expect(rows).toHaveLength(3);
    expect(rows[0].id).toBe("length");
    expect(rows[0].value).toBe("needs captions");
    expect(rows[1].id).toBe("pattern");
    expect(rows[1].value).toBe("needs captions");
    expect(rows[1].note).toBeNull();
    expect(rows[2].id).toBe("title");
    expect(rows[2].value).toBe("No separate title");
  });

  it("handles 12-word question with overlay at 0.4", () => {
    const m = makeMeasures({
      openingSpeech: "What did you do when you saw the thing on the table?",
      firstOverlayAt: 0.4,
    });
    const rows = openingRows(m);
    expect(rows[0].value).toBe("12 words");
    expect(rows[0].note).toContain("usual range");
    expect(rows[1].value).toBe("Asks a question");
    expect(rows[2].value).toBe("Title at 0.4 s");
  });

  it("handles 2-word line", () => {
    const m = makeMeasures({ openingSpeech: "Hi there." });
    const rows = openingRows(m);
    expect(rows[0].value).toBe("2 words");
  });

  it("handles exactly 25 words", () => {
    const sentence = Array.from({ length: 25 }, (_, i) => `word${i}`).join(" ") + ".";
    const m = makeMeasures({ openingSpeech: sentence });
    const rows = openingRows(m);
    expect(rows[0].value).toBe("25 words");
    expect(rows[0].note).toContain("Longer than most");
  });

  it("notes late overlay", () => {
    const m = makeMeasures({ openingSpeech: "Hello world.", firstOverlayAt: 4 });
    const rows = openingRows(m);
    expect(rows[2].note).toContain("late");
  });
});
