import { describe, expect, it } from "vitest";
import { viewerCoverage } from "@/lib/coach/viewerCoverage";

describe("viewerCoverage", () => {
  it("puts ask in said when at least one word is found", () => {
    const asks = [{ ask: "ask1", words: ["hello"] }];
    const result = viewerCoverage(asks, "hello world");
    expect(result.said).toEqual(["ask1"]);
    expect(result.notSaid).toEqual([]);
  });

  it("puts ask in notSaid when no words are found", () => {
    const asks = [{ ask: "ask1", words: ["hello"] }];
    const result = viewerCoverage(asks, "world");
    expect(result.said).toEqual([]);
    expect(result.notSaid).toEqual(["ask1"]);
  });

  it("matches word at start of a word ignoring case", () => {
    const asks = [{ ask: "ask1", words: ["notice"] }];
    const result = viewerCoverage(asks, "it was Noticeable");
    expect(result.said).toEqual(["ask1"]);
  });

  it("matches word at start of a word (suffix)", () => {
    const asks = [{ ask: "ask1", words: ["work"] }];
    const result = viewerCoverage(asks, "works");
    expect(result.said).toEqual(["ask1"]);
  });

  it("does not match word if not at start of a word", () => {
    const asks = [{ ask: "ask1", words: ["cat"] }];
    const result = viewerCoverage(asks, "scat");
    expect(result.notSaid).toEqual(["ask1"]);
  });

  it("does not match word if not at start of a word (bathroom)", () => {
    const asks = [{ ask: "ask1", words: ["room"] }];
    const result = viewerCoverage(asks, "bathroom");
    expect(result.notSaid).toEqual(["ask1"]);
  });

  it("handles phrase with space", () => {
    const asks = [{ ask: "ask1", words: ["spare room"] }];
    const result = viewerCoverage(asks, "there is a spare room");
    expect(result.said).toEqual(["ask1"]);
  });

  it("handles special regex characters literally", () => {
    const asks = [{ ask: "ask1", words: ["c++"] }];
    const result = viewerCoverage(asks, "I like c++");
    expect(result.said).toEqual(["ask1"]);
  });

  it("puts ask with no words in notSaid", () => {
    const asks = [{ ask: "ask1", words: [] }];
    const result = viewerCoverage(asks, "anything");
    expect(result.notSaid).toEqual(["ask1"]);
  });

  it("puts everything in notSaid when spoken is empty", () => {
    const asks = [
      { ask: "ask1", words: ["hello"] },
      { ask: "ask2", words: ["world"] },
    ];
    const result = viewerCoverage(asks, "");
    expect(result.said).toEqual([]);
    expect(result.notSaid).toEqual(["ask1", "ask2"]);
  });

  it("keeps order of input", () => {
    const asks = [
      { ask: "ask1", words: ["hello"] },
      { ask: "ask2", words: ["world"] },
      { ask: "ask3", words: ["hello"] },
    ];
    const result = viewerCoverage(asks, "hello");
    expect(result.said).toEqual(["ask1", "ask3"]);
    expect(result.notSaid).toEqual(["ask2"]);
  });
});
