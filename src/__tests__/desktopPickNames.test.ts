import { describe, it, expect } from "vitest";
import { parsePiecesReply } from "../../desktop/lib/pickPieces.mjs";

describe("desktopPickNames", () => {
  const ask = {
    lines: [
      { start: 0, end: 2, text: "The cat is here." },
      { start: 10, end: 12, text: "It is cute." },
      { start: 20, end: 22, text: "The smell went away." },
    ],
    min: 2,
    max: 10,
    about: "cat",
  };

  it("proof on the second piece comes back as Proof", () => {
    const content = JSON.stringify({
      pieces: [[1, 1, "intro"], [3, 3, "proof"]],
      why: "test",
    });
    const result = parsePiecesReply(content, ask);
    expect(result).not.toBeNull();
    expect(result!.pieces.length).toBe(2);
    expect(result!.pieces[0].label).toBe("Opening");
    expect(result!.pieces[1].label).toBe("Proof");
  });

  it("very long name here leaves no label", () => {
    const content = JSON.stringify({
      pieces: [[1, 1, "intro"], [3, 3, "very long name here"]],
      why: "test",
    });
    const result = parsePiecesReply(content, ask);
    expect(result).not.toBeNull();
    expect(result!.pieces.length).toBe(2);
    expect(result!.pieces[0].label).toBe("Opening");
    expect(result!.pieces[1].label).toBeUndefined();
  });

  it("$5 leaves no label", () => {
    const content = JSON.stringify({
      pieces: [[1, 1, "intro"], [3, 3, "$5"]],
      why: "test",
    });
    const result = parsePiecesReply(content, ask);
    expect(result).not.toBeNull();
    expect(result!.pieces.length).toBe(2);
    expect(result!.pieces[0].label).toBe("Opening");
    expect(result!.pieces[1].label).toBeUndefined();
  });

  it("the first piece is Opening even when the model named it intro", () => {
    const content = JSON.stringify({
      pieces: [[1, 1, "intro"], [3, 3, "proof"]],
      why: "test",
    });
    const result = parsePiecesReply(content, ask);
    expect(result).not.toBeNull();
    expect(result!.pieces[0].label).toBe("Opening");
  });
});
