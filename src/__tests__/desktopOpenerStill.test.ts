import { describe, it, expect } from "vitest";
import { openerNumbers } from "../../desktop/lib/pickPieces.mjs";

describe("openerNumbers product_still rule", () => {
  it("a. product_still scene with litter box in text gives [1]", () => {
    const lines = [{ start: 60.9, end: 65, text: "Honestly I just propped it on the side of my cat's litter box." }];
    const scenes = [{ time: 61, shows: "x", tags: ["product_still"] }];
    expect(openerNumbers(lines, scenes)).toEqual([1]);
  });

  it("b. face scene gives []", () => {
    const lines = [{ start: 60.9, end: 65, text: "Honestly I just propped it on the side of my cat's litter box." }];
    const scenes = [{ time: 61, shows: "x", tags: ["face"] }];
    expect(openerNumbers(lines, scenes)).toEqual([]);
  });

  it("c. product_still scene without litter box in text gives []", () => {
    const lines = [{ start: 60.9, end: 65, text: "Honestly I just put it on the shelf in the hall." }];
    const scenes = [{ time: 61, shows: "x", tags: ["product_still"] }];
    expect(openerNumbers(lines, scenes)).toEqual([]);
  });

  it("d. product_in_use scene gives [1]", () => {
    const lines = [{ start: 60.9, end: 65, text: "Honestly I just propped it on the side of my cat's litter box." }];
    const scenes = [{ time: 61, shows: "x", tags: ["product_in_use"] }];
    expect(openerNumbers(lines, scenes)).toEqual([1]);
  });

  it("e. line that cannot open gives []", () => {
    const lines = [{ start: 60.9, end: 65, text: "Also I put it on the litter box." }];
    const scenes = [{ time: 61, shows: "x", tags: ["product_still"] }];
    expect(openerNumbers(lines, scenes)).toEqual([]);
  });
});
