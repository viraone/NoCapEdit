import { describe, expect, it } from "vitest";
import {
  popupHeaderFacts,
  warningTagLabels,
  cardMetaLine,
  partRoleSentence,
} from "@/lib/coach/popupLayout";

describe("popupHeaderFacts", () => {
  it("formats start: 1, end: 12 as '11 s · starts at 0:01'", () => {
    const result = popupHeaderFacts({ start: 1, end: 12 });
    expect(result).toBe("11 s \u00b7 starts at 0:01");
  });

  it("respects internal cuts", () => {
    const result = popupHeaderFacts({ start: 1, end: 12, cuts: [{ start: 5, end: 8 }] });
    expect(result).toBe("8 s \u00b7 starts at 0:01");
  });
});

describe("warningTagLabels", () => {
  it("uppercases first char and filters empty", () => {
    const result = warningTagLabels([
      { short: "longer than 10 s" },
      { short: "Opening without product and result" },
    ]);
    expect(result).toEqual(["Longer than 10 s", "Opening without product and result"]);
  });
});

describe("cardMetaLine", () => {
  it("splits fromSeconds: 424 with facts into meta, warnings, notes", () => {
    const result = cardMetaLine(424, ["No smell or odor in the first 3 s", "6 s long"]);
    expect(result.meta).toBe("7:04 \u00b7 6 s long");
    expect(result.warnings).toEqual(["No smell or odor in the first 3 s"]);
    expect(result.notes).toEqual([]);
  });

  it("keeps quoted facts in notes", () => {
    const result = cardMetaLine(424, ["Says \u201csmell\u201d at 2.1 s"]);
    expect(result.notes).toEqual(["Says \u201csmell\u201d at 2.1 s"]);
  });
});

describe("partRoleSentence", () => {
  it("returns expected sentences for known part names", () => {
    expect(partRoleSentence("Opening")).toBe("The first thing viewers hear. It decides if they keep watching.");
    expect(partRoleSentence("How it works")).toBe("Shows what the product does.");
    expect(partRoleSentence("Worry")).toBe("An honest downside, or a doubt viewers may have.");
    expect(partRoleSentence("Proof")).toBe("Why viewers should believe it.");
    expect(partRoleSentence("Ending")).toBe("The last thing they hear.");
  });

  it("returns empty string for unknown part name", () => {
    expect(partRoleSentence("Extra piece")).toBe("");
  });
});
