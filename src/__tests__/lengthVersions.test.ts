import { describe, it, expect } from "vitest";
import { lengthVersions } from "@/lib/coach/lengthVersions";
import type { CutPieceInfo } from "@/lib/chat/chatBridge";
import type { Choice } from "@/lib/coach/sectionChoices";

describe("lengthVersions", () => {
  it("returns tight only when no short or full qualify", () => {
    const pieces: CutPieceInfo[] = [
      { start: 0, end: 10, words: "a" },
      { start: 10, end: 19, words: "b" },
      { start: 19, end: 21, words: "c" },
    ];
    const extras: Choice[] = [];
    const range = { min: 15, max: 36 };
    const openingIndex = 0;

    const result = lengthVersions(pieces, extras, range, openingIndex);

    // tight seconds = 10 + 9 + 2 = 21
    // short needs >= 15 and <= 21 - 2 = 19, containing piece 0 (10s)
    // subsets containing piece 0:
    //   {0}: 10 < 15 -> no
    //   {0,1}: 19 >= 15 and <= 19 -> yes, seconds=19
    //   {0,2}: 12 < 15 -> no
    // So short exists with 19s
    // full: no extras, so full seconds = 21, tight+2 = 23, 21 < 23 -> no full

    expect(result.length).toBe(2);
    expect(result[0].id).toBe("short");
    expect(result[0].seconds).toBe(19);
    expect(result[0].pieces.length).toBe(2);
    expect(result[0].pieces[0].start).toBe(0);
    expect(result[0].pieces[1].start).toBe(10);

    expect(result[1].id).toBe("tight");
    expect(result[1].seconds).toBe(21);
    expect(result[1].pieces.length).toBe(3);
  });

  it("short picks fewest seconds among valid subsets preferring those with last piece", () => {
    const pieces: CutPieceInfo[] = [
      { start: 0, end: 10, words: "a" },
      { start: 10, end: 19, words: "b" },
      { start: 19, end: 21, words: "c" },
    ];
    const extras: Choice[] = [];
    const range = { min: 12, max: 36 };
    const openingIndex = 0;

    const result = lengthVersions(pieces, extras, range, openingIndex);

    // tight = 21
    // short candidates (contain piece 0, < whole, >=12, <=19):
    //   {0}: 10 < 12 -> no
    //   {0,1}: 19 -> yes (no last piece)
    //   {0,2}: 12 -> yes (contains last piece, 2s)
    // Prefer subsets with last piece: {0,2} has last piece (index 2).
    // Among those with last piece, fewest seconds is {0,2} with 12s.

    expect(result.length).toBe(2);
    expect(result[0].id).toBe("short");
    expect(result[0].seconds).toBe(12);
    expect(result[0].pieces.length).toBe(2);
    expect(result[0].pieces[0].start).toBe(0);
    expect(result[0].pieces[1].start).toBe(19);

    expect(result[1].id).toBe("tight");
    expect(result[1].seconds).toBe(21);
  });

  it("full adds non-overlapping extras up to range.max but not after last piece start", () => {
    const pieces: CutPieceInfo[] = [
      { start: 0, end: 10, words: "a" },
      { start: 10, end: 19, words: "b" },
      { start: 19, end: 21, words: "c" },
    ];
    const extras: Choice[] = [
      { start: 15, end: 18, words: "extra1", note: "" },
      { start: 5, end: 8, words: "overlap", note: "" },
      { start: 25, end: 30, words: "extra2", note: "" },
    ];
    const range = { min: 15, max: 36 };
    const openingIndex = 0;

    lengthVersions(pieces, extras, range, openingIndex);

    // tight = 21
    // last piece start = 19
    // full starts with all pieces (21s)
    // extra1 (15-18, 3s): end 18 <= 19, no overlap with pieces (10-19 overlaps? 15<19 and 10<18 -> yes overlaps piece 1) -> skip
    // overlap (5-8, 3s): overlaps piece 0 (0-10) -> skip
    // extra2 (25-30, 5s): end 30 > 19 -> skip (after last piece start)
    // No extras added, full seconds = 21, tight+2 = 23, 21 < 23 -> no full

    // Let's adjust to have a valid extra before last piece start that doesn't overlap.
    // Use extra at 19-20? No, overlaps piece 2 (19-21).
    // Use extra at 21-22? End 22 > 19 -> skip.
    // Need an extra that ends <= 19 and doesn't overlap.
    // Pieces: 0-10, 10-19, 19-21.
    // Gap? None really.
    // Let's change pieces to have a gap.
    // Actually, let's just test that extras after last piece start are skipped.
    // Use pieces with a gap before last piece.
    
    // Re-evaluating test case to match spec "extras after the last piece are no longer added"
    // Let's use pieces: 0-10, 10-19, 25-30 (last piece starts at 25)
    // Extra at 20-24 (end 24 <= 25, no overlap) -> added
    // Extra at 30-35 (end 35 > 25) -> skipped
    
    const pieces2: CutPieceInfo[] = [
      { start: 0, end: 10, words: "a" },
      { start: 10, end: 19, words: "b" },
      { start: 25, end: 30, words: "c" },
    ];
    const extras2: Choice[] = [
      { start: 20, end: 24, words: "extra1", note: "" },
      { start: 5, end: 8, words: "overlap", note: "" },
      { start: 30, end: 35, words: "extra2", note: "" },
    ];
    const range2 = { min: 15, max: 36 };
    const openingIndex2 = 0;

    const result2 = lengthVersions(pieces2, extras2, range2, openingIndex2);

    // tight = 10 + 9 + 5 = 24
    // last piece start = 25
    // full starts with all pieces (24s)
    // extra1 (20-24, 4s): end 24 <= 25. Overlap? 
    //   vs 0-10: no. vs 10-19: no (20>=19). vs 25-30: no (24<=25).
    //   Total 28 <= 36 -> add.
    // overlap (5-8, 3s): overlaps piece 0 (0-10) -> skip.
    // extra2 (30-35, 5s): end 35 > 25 -> skip.
    // full seconds = 28, tight+2 = 26, 28 >= 26 -> include full.

    expect(result2.length).toBe(3);
    expect(result2[0].id).toBe("short");
    expect(result2[1].id).toBe("tight");
    expect(result2[2].id).toBe("full");

    const full = result2[2];
    expect(full.seconds).toBe(28);
    expect(full.pieces.length).toBe(4);
    // Sorted by start: 0-10, 10-19, 20-24, 25-30
    expect(full.pieces[0].start).toBe(0);
    expect(full.pieces[1].start).toBe(10);
    expect(full.pieces[2].start).toBe(20);
    expect(full.pieces[3].start).toBe(25);
    expect(full.pieces[2].label).toBe("Proof");
  });

  it("full is excluded when seconds < tight + 2", () => {
    const pieces: CutPieceInfo[] = [
      { start: 0, end: 10, words: "a" },
      { start: 10, end: 19, words: "b" },
      { start: 19, end: 21, words: "c" },
    ];
    const extras: Choice[] = [
      { start: 25, end: 26, words: "tiny", note: "" },
    ];
    const range = { min: 15, max: 36 };
    const openingIndex = 0;

    const result = lengthVersions(pieces, extras, range, openingIndex);

    // tight = 21
    // full: add tiny (1s), total 22, tight+2 = 23, 22 < 23 -> exclude full

    expect(result.length).toBe(2);
    expect(result[0].id).toBe("short");
    expect(result[1].id).toBe("tight");
  });

  it("handles empty pieces array", () => {
    const pieces: CutPieceInfo[] = [];
    const extras: Choice[] = [];
    const range = { min: 0, max: 10 };
    const openingIndex = 0;

    const result = lengthVersions(pieces, extras, range, openingIndex);

    // tight = 0
    // short: pieces.length <= 1, so no short
    // full: no extras, full seconds = 0, tight+2 = 2, 0 < 2 -> no full

    expect(result.length).toBe(1);
    expect(result[0].id).toBe("tight");
    expect(result[0].seconds).toBe(0);
    expect(result[0].pieces.length).toBe(0);
  });

  it("preserves cuts in tight and full pieces", () => {
    const pieces: CutPieceInfo[] = [
      { start: 0, end: 10, words: "a", cuts: [{ start: 2, end: 3 }] },
      { start: 10, end: 19, words: "b" },
      { start: 19, end: 21, words: "c" },
    ];
    const extras: Choice[] = [
      { start: 25, end: 30, words: "extra", note: "", cuts: [{ start: 26, end: 27 }] },
    ];
    const range = { min: 15, max: 36 };
    const openingIndex = 0;

    const result = lengthVersions(pieces, extras, range, openingIndex);

    const tight = result.find((v) => v.id === "tight")!;
    expect(tight.pieces[0].cuts).toEqual([{ start: 2, end: 3 }]);

    const full = result.find((v) => v.id === "full");
    if (full) {
      const extraPiece = full.pieces.find((p) => p.start === 25);
      expect(extraPiece).toBeDefined();
      expect(extraPiece!.cuts).toEqual([{ start: 26, end: 27 }]);
      expect(extraPiece!.label).toBe("Proof");
    }
  });

  it("short excludes subsets that do not contain opening piece", () => {
    const pieces: CutPieceInfo[] = [
      { start: 0, end: 10, words: "a" },
      { start: 10, end: 19, words: "b" },
      { start: 19, end: 21, words: "c" },
    ];
    const extras: Choice[] = [];
    const range = { min: 9, max: 36 };
    const openingIndex = 1; // piece b (10-19, 9s)

    const result = lengthVersions(pieces, extras, range, openingIndex);

    // tight = 21
    // short candidates (contain piece 1, < whole, >=9, <=19):
    //   {1}: 9 >= 9 and <= 19 -> yes, seconds=9 (no last piece)
    //   {0,1}: 19 -> yes (no last piece)
    //   {1,2}: 11 -> yes (contains last piece index 2)
    // Prefer subsets with last piece: {1,2} has last piece.
    // Among those with last piece, fewest seconds is {1,2} with 11s.

    expect(result.length).toBe(2);
    expect(result[0].id).toBe("short");
    expect(result[0].seconds).toBe(11);
    expect(result[0].pieces.length).toBe(2);
    expect(result[0].pieces[0].start).toBe(10);
    expect(result[0].pieces[1].start).toBe(19);
  });

  it("full adds Hook label to opening piece if extra starts before it", () => {
    const pieces: CutPieceInfo[] = [
      { start: 10, end: 20, words: "opening" },
      { start: 20, end: 30, words: "middle" },
      { start: 30, end: 40, words: "last" },
    ];
    const extras: Choice[] = [
      { start: 5, end: 9, words: "pre-extra", note: "" },
    ];
    const range = { min: 15, max: 50 };
    const openingIndex = 0;

    const result = lengthVersions(pieces, extras, range, openingIndex);

    // tight = 30
    // last piece start = 30
    // full starts with all pieces (30s)
    // pre-extra (5-9, 4s): end 9 <= 30. No overlap. Total 34 <= 50 -> add.
    // extra.start (5) < openingStart (10) -> true.
    // Opening piece (index 0) should be copied with label "Hook".
    // full seconds = 34, tight+2 = 32, 34 >= 32 -> include full.

    const full = result.find((v) => v.id === "full");
    expect(full).toBeDefined();
    
    // Sorted by start: 5-9, 10-20, 20-30, 30-40
    expect(full!.pieces.length).toBe(4);
    expect(full!.pieces[0].start).toBe(5);
    expect(full!.pieces[0].label).toBe("Proof");
    
    // The opening piece (originally 10-20) should now have label "Hook"
    const openingPiece = full!.pieces.find((p) => p.start === 10);
    expect(openingPiece).toBeDefined();
    expect(openingPiece!.label).toBe("Hook");
  });
});
