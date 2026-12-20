import { describe, expect, it } from "vitest";
import { resultOpening } from "../../desktop/lib/openingLine.mjs";

const c = (n: number, start: number, end: number, text: string, over: Partial<{ allowed: boolean; canOpen: boolean }> = {}) => ({ n, start, end, text, allowed: true, canOpen: true, ...over });

describe("resultOpening", () => {
  it("kind line", () => {
    const marked = [
      c(1, 0, 4, "I walked into her house."),
      c(2, 4, 8, "This little filter really works."),
    ];
    const res = resultOpening(marked);
    expect(res?.kind).toBe("line");
    expect(res?.line).toBe(marked[1]);
  });

  it("kind pair", () => {
    const marked = [
      c(1, 0, 4, "She has three cats."),
      c(2, 12, 18, "Apparently she got this new type of filter that sits on top of the litter box."),
      c(3, 18, 20, "Yeah, dude, it works."),
      c(4, 20, 23, "I can't smell anything in her house anymore."),
    ];
    const res = resultOpening(marked);
    expect(res?.kind).toBe("pair");
    expect(res?.line).toEqual({
      n: 2,
      start: 12,
      end: 20,
      text: "Apparently she got this new type of filter that sits on top of the litter box. Yeah, dude, it works.",
      allowed: true,
      canOpen: true,
    });
  });

  it("pair longer than 10 seconds is not a pair", () => {
    const marked = [
      c(1, 0, 9, "She got this new type of filter for the box."),
      c(2, 9, 12, "Yeah, it works."),
      c(3, 12, 14, "It smells normal now."),
    ];
    const res = resultOpening(marked);
    expect(res?.kind).toBe("result");
    expect(res?.line).toEqual({
      n: 2,
      start: 9,
      end: 14,
      text: "Yeah, it works. It smells normal now.",
      allowed: true,
      canOpen: true,
    });
  });

  it("pair with gap over 1.5s is not a pair", () => {
    const marked = [
      c(1, 0, 5, "She got this new filter."),
      c(2, 8, 10, "Yeah, it works."),
    ];
    const res = resultOpening(marked);
    expect(res?.kind).toBe("result");
    expect(res?.line).toBe(marked[1]);
  });

  it("question cannot be first half of pair", () => {
    const marked = [
      c(1, 0, 3, "Does the filter do anything?"),
      c(2, 3, 5, "Yeah, it works."),
    ];
    const res = resultOpening(marked);
    expect(res?.kind).toBe("result");
  });

  it("hedged line is not a works clause", () => {
    const marked = [
      c(1, 0, 4, "The filter is supposed to work."),
      c(2, 4, 8, "It never works for me."),
    ];
    const res = resultOpening(marked);
    expect(res).toBeNull();
  });

  it("clause that may not open is skipped", () => {
    const marked = [
      c(1, 0, 4, "This filter works.", { canOpen: false }),
      c(2, 10, 13, "The purifier stops the smell."),
    ];
    const res = resultOpening(marked);
    expect(res?.kind).toBe("line");
    expect(res?.line).toBe(marked[1]);
  });

  it("not-allowed clause is never used", () => {
    const marked = [
      c(1, 0, 4, "She got this new filter.", { allowed: false }),
      c(2, 4, 6, "Yeah, it works."),
    ];
    const res = resultOpening(marked);
    expect(res?.kind).toBe("result");
    expect(res?.line).toBe(marked[1]);
  });

  it("only a product description", () => {
    const marked = [
      c(1, 0, 9, "The purifier is a powerful yet quiet unit which draws in all air."),
    ];
    const res = resultOpening(marked);
    expect(res).toBeNull();
  });

  it("empty or undefined input returns null and input is unchanged", () => {
    expect(resultOpening([])).toBeNull();
    expect(resultOpening(undefined as never)).toBeNull();

    const marked = [
      c(1, 0, 4, "She has three cats."),
      c(2, 12, 18, "Apparently she got this new type of filter that sits on top of the litter box."),
      c(3, 18, 20, "Yeah, dude, it works."),
      c(4, 20, 23, "I can't smell anything in her house anymore."),
    ];
    const before = JSON.stringify(marked);
    resultOpening(marked);
    const after = JSON.stringify(marked);
    expect(after).toBe(before);
  });
});
