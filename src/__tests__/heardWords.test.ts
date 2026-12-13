import { describe, it, expect } from "vitest";
import { keepHeardWords } from "@/lib/coach/heardWords";

describe("keepHeardWords", () => {
  const span = { start: 6, end: 10 };

  it("moves late words back inside the span when they match heard tokens", () => {
    const cues = [
      {
        start: 9.66,
        end: 10.6,
        text: "on this list. It",
        words: [
          { start: 9.66, end: 9.82, text: "on" },
          { start: 9.82, end: 10, text: "this" },
          { start: 10, end: 10.4, text: "list." },
          { start: 10.4, end: 10.6, text: "It" }
        ]
      }
    ];
    const heard = "a bit different from the other ones on this list.";

    const result = keepHeardWords(cues, span, heard);

    expect(result).not.toBe(cues);
    expect(result[0].words).toHaveLength(4);
    expect(result[0].words![2].text).toBe("list.");
    expect(result[0].words![2].start).toBeCloseTo(9.91);
    expect(result[0].words![2].end).toBeCloseTo(10);
    expect(result[0].words![3].text).toBe("It");
    expect(result[0].words![3].start).toBe(10.4);
    expect(result[0].text).toBe("on this list. It");
  });

  it("moves words from a later cue to the owner", () => {
    const cues = [
      {
        start: 9.66,
        end: 10,
        text: "on this",
        words: [
          { start: 9.66, end: 9.82, text: "on" },
          { start: 9.82, end: 10, text: "this" }
        ]
      },
      {
        start: 10,
        end: 10.6,
        text: "list. It",
        words: [
          { start: 10, end: 10.4, text: "list." },
          { start: 10.4, end: 10.6, text: "It" }
        ]
      }
    ];
    const heard = "a bit different from the other ones on this list.";

    const result = keepHeardWords(cues, span, heard);

    expect(result).not.toBe(cues);
    expect(result).toHaveLength(2);
    expect(result[0].text).toBe("on this list.");
    expect(result[0].words).toHaveLength(3);
    expect(result[0].words![2].text).toBe("list.");
    expect(result[1].text).toBe("It");
    expect(result[1].start).toBe(10.4);
    expect(result[1].words).toHaveLength(1);
    expect(result[1].words![0].text).toBe("It");
  });

  it("returns the same array if heard ends at 'on this.'", () => {
    const cues = [
      {
        start: 9.66,
        end: 10.6,
        text: "on this list. It",
        words: [
          { start: 9.66, end: 9.82, text: "on" },
          { start: 9.82, end: 10, text: "this" },
          { start: 10, end: 10.4, text: "list." },
          { start: 10.4, end: 10.6, text: "It" }
        ]
      }
    ];
    const heard = "a bit different from the other ones on this.";

    const result = keepHeardWords(cues, span, heard);
    expect(result).toBe(cues);
  });

  it("returns the same array if heard is null", () => {
    const cues = [
      {
        start: 9.66,
        end: 10.6,
        text: "on this list. It",
        words: [
          { start: 9.66, end: 9.82, text: "on" },
          { start: 9.82, end: 10, text: "this" },
          { start: 10, end: 10.4, text: "list." },
          { start: 10.4, end: 10.6, text: "It" }
        ]
      }
    ];
    const result = keepHeardWords(cues, span, null);
    expect(result).toBe(cues);
  });

  it("returns the same array if the next word starts too late", () => {
    const cues = [
      {
        start: 9.66,
        end: 10.6,
        text: "on this list. It",
        words: [
          { start: 9.66, end: 9.82, text: "on" },
          { start: 9.82, end: 10, text: "this" },
          { start: 12, end: 12.4, text: "list." },
          { start: 12.4, end: 12.6, text: "It" }
        ]
      }
    ];
    const heard = "a bit different from the other ones on this list.";

    const result = keepHeardWords(cues, span, heard);
    expect(result).toBe(cues);
  });
});
