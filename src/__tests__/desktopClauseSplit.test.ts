import { describe, expect, it } from "vitest";
import { clauseLines, lineFlags } from "../../desktop/lib/cutPieces.mjs";

describe("a sentence is never cut at a comma so its second half can open", () => {
  const text =
    "Instead of mounting it onto a covered litter box or mounting it on the wall, honestly I just propped it on the side of my cat's litter box.";

  it("keeps the whole sentence as one line", () => {
    const out = clauseLines([{ start: 58, end: 64, text }]);
    expect(out.map((c: { text: string }) => c.text)).toEqual([text]);
  });

  it("does not let that sentence open, because it leans back", () => {
    expect(lineFlags(text).leansBack).toBe(true);
  });
});
