import { describe, expect, it } from "vitest";
import { ADD_ANYWAY, missingAfter, missingSentence, missingTitle, partName, pieceRank } from "@/lib/coach/missingTexts";

describe("partName", () => {
  it("maps Why to How it works, Proof to Proof, Ending to Ending", () => {
    expect(partName("Why")).toBe("How it works");
    expect(partName("Proof")).toBe("Proof");
    expect(partName("Ending")).toBe("Ending");
  });
});

describe("missingTitle", () => {
  it("builds the title from the part name", () => {
    expect(missingTitle("Why")).toBe('Your short video has no "How it works" part');
    expect(missingTitle("Ending")).toBe('Your short video has no "Ending" part');
  });
});

describe("missingSentence", () => {
  it("includes the lacks text when present", () => {
    expect(missingSentence("Why", "says where or how it is used, not how it works")).toBe(
      "Your original video has no line that clearly explains how it works. The nearest line is below, and it may not do the job (says where or how it is used, not how it works)."
    );
  });

  it("omits the lacks text when empty", () => {
    expect(missingSentence("Ending", "")).toBe(
      "Your original video has no line that clearly gives a verdict. The nearest line is below."
    );
  });

  it("omits the lacks text when whitespace only", () => {
    expect(missingSentence("Proof", "  ")).toBe(
      "Your original video has no line that clearly states a result. The nearest line is below."
    );
  });
});

describe("ADD_ANYWAY", () => {
  it("is the fixed label", () => {
    expect(ADD_ANYWAY).toBe("Add this line anyway");
  });
});

describe("missingAfter", () => {
  it("returns the index after the last lower-ranked piece", () => {
    expect(missingAfter("Why", ["Opening", "Proof", "Ending"])).toBe(0);
    expect(missingAfter("Ending", ["Opening", "Proof"])).toBe(1);
    expect(missingAfter("Proof", ["Opening", "How it works", "Ending"])).toBe(1);
    expect(missingAfter("Why", ["Proof", "Ending"])).toBe(-1);
    expect(missingAfter("Ending", ["Opening", "Piece", "Proof", "Piece"])).toBe(2);
    expect(missingAfter("Why", [])).toBe(-1);
  });
});

describe("pieceRank", () => {
  it("returns -1 for unknown names", () => {
    expect(pieceRank("Piece")).toBe(-1);
  });
});
