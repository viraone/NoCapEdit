import { describe, expect, it } from "vitest";
import { pendingChanges, timelineMarks } from "@/lib/chat/timelineMarks";
import type { ChatMessage } from "@/lib/chat/chatStore";
import type { PlannedChange } from "@/lib/chat/changeTypes";

const msg = (proposal?: ChatMessage["proposal"]): ChatMessage =>
  ({ id: 1, role: "ai", text: "", proposal } as ChatMessage);

const proposal = (changes: PlannedChange[], basis: string, after?: string) =>
  ({ changes, refused: [], basis, after });

describe("pendingChanges", () => {
  const changes: PlannedChange[] = [{ type: "remove_piece", summary: "s", clipId: "c1" }];

  it("returns changes of last proposal when not applied and basis matches", () => {
    expect(pendingChanges([msg(proposal(changes, "p"))], "p")).toBe(changes);
  });

  it("returns empty when proposal has after", () => {
    expect(pendingChanges([msg(proposal(changes, "p", "x"))], "p")).toEqual([]);
  });

  it("returns empty when print differs", () => {
    expect(pendingChanges([msg(proposal(changes, "p"))], "other")).toEqual([]);
  });

  it("returns empty when messages undefined", () => {
    expect(pendingChanges(undefined, "p")).toEqual([]);
  });

  it("returns empty when later proposal does not match although earlier does", () => {
    const messages = [msg(proposal(changes, "p")), msg(proposal([], "no"))];
    expect(pendingChanges(messages, "p")).toEqual([]);
  });
});

describe("timelineMarks", () => {
  it("remove_piece gives cut mark", () => {
    const m = timelineMarks([{ type: "remove_piece", summary: "s", clipId: "c1" }]);
    expect(m.pieces.c1).toEqual({ kind: "cut", label: "AI: cut" });
  });

  it("move_piece with to 1 gives label", () => {
    const m = timelineMarks([{ type: "move_piece", summary: "s", clipId: "c1", to: 1 }]);
    expect(m.pieces.c1).toEqual({ kind: "move", label: "AI: move to 1" });
  });

  it("trim then move on same clip combines labels", () => {
    const m = timelineMarks([
      { type: "trim_piece", summary: "s", clipId: "c1", start: 0, end: 1 },
      { type: "move_piece", summary: "s", clipId: "c1", to: 1 },
    ]);
    expect(m.pieces.c1).toEqual({ kind: "trim", label: "AI: trim, move to 1" });
  });

  it("remove after trim gives exactly the cut mark", () => {
    const m = timelineMarks([
      { type: "trim_piece", summary: "s", clipId: "c1", start: 0, end: 1 },
      { type: "remove_piece", summary: "s", clipId: "c1" },
    ]);
    expect(m.pieces.c1).toEqual({ kind: "cut", label: "AI: cut" });
  });

  it("set_text and fix_caption ids collected without duplicates", () => {
    const m = timelineMarks([
      { type: "set_text", summary: "s", overlayId: "o1", words: "w" },
      { type: "set_text", summary: "s", overlayId: "o1", words: "w" },
      { type: "fix_caption", summary: "s", cueId: "q1", from: "a", to: "b" },
      { type: "fix_caption", summary: "s", cueId: "q1", from: "a", to: "b" },
    ]);
    expect(m.texts).toEqual(["o1"]);
    expect(m.cues).toEqual(["q1"]);
  });

  it("music_volume with percent 20 gives music label", () => {
    const m = timelineMarks([{ type: "music_volume", summary: "s", percent: 20 }]);
    expect(m.music).toBe("AI: music 20%");
  });

  it("cut_fillers with two ranges gives cuts of two entries", () => {
    const m = timelineMarks([
      { type: "cut_fillers", summary: "s", ranges: [{ from: 1, to: 2 }, { from: 5, to: 6 }] },
    ]);
    expect(m.cuts).toEqual([{ from: 1, to: 2 }, { from: 5, to: 6 }]);
  });

  it("overlapping ranges from cut_words and tighten_pauses are merged into one", () => {
    const m = timelineMarks([
      { type: "cut_words", summary: "s", ranges: [{ from: 1, to: 3 }] },
      { type: "tighten_pauses", summary: "s", ranges: [{ from: 2, to: 4 }] },
    ]);
    expect(m.cuts).toEqual([{ from: 1, to: 4 }]);
  });

  it("cut_start seconds 1.5 gives cuts [{from:0,to:1.5}]", () => {
    const m = timelineMarks([{ type: "cut_start", summary: "s", seconds: 1.5 }]);
    expect(m.cuts).toEqual([{ from: 0, to: 1.5 }]);
  });

  it("a plan with only remove_piece gives cuts []", () => {
    const m = timelineMarks([{ type: "remove_piece", summary: "s", clipId: "c1" }]);
    expect(m.cuts).toEqual([]);
  });

  it("keep_laughs ranges appear in cuts", () => {
    const m = timelineMarks([
      { type: "keep_laughs", summary: "s", ranges: [{ from: 1, to: 2 }, { from: 5, to: 6 }] },
    ]);
    expect(m.cuts).toEqual([{ from: 1, to: 2 }, { from: 5, to: 6 }]);
  });

  it("fit_length ranges appear in cuts", () => {
    const m = timelineMarks([
      { type: "fit_length", summary: "s", ranges: [{ from: 3, to: 4 }] },
    ]);
    expect(m.cuts).toEqual([{ from: 3, to: 4 }]);
  });

  it("open_with_laugh appears in highlights", () => {
    const m = timelineMarks([
      { type: "open_with_laugh", summary: "s", from: 1, to: 2 },
    ]);
    expect(m.highlights).toEqual([{ from: 1, to: 2, label: "copied to the front" }]);
  });

  it("zoom_laugh appears in highlights", () => {
    const m = timelineMarks([
      { type: "zoom_laugh", summary: "s", from: 3, to: 4 },
    ]);
    expect(m.highlights).toEqual([{ from: 3, to: 4, label: "zoom" }]);
  });

  it("no highlights when no highlight changes", () => {
    const m = timelineMarks([{ type: "remove_piece", summary: "s", clipId: "c1" }]);
    expect(m.highlights).toEqual([]);
  });
});
