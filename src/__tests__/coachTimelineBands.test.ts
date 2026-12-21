import { describe, expect, it } from "vitest";
import {
  PART_COLORS,
  MIN_BAND_PX,
  missingPartLabel,
  buildTimelineBands,
  bandPixelRect,
  zoomRangeForBands,
  dragBandEdge,
  applyDragToPieces,
} from "@/lib/coach/timelineBands";
import {
  isSessionCurrent,
  useTimelinePick,
  type TimelinePickSession,
} from "@/lib/coach/timelinePickStore";
import type { Span } from "@/lib/coach/editPiece";

describe("buildTimelineBands", () => {
  it("produces 4 bands with exact times, names and colours", () => {
    const pieces = [
      { start: 0, end: 10, words: "intro", label: "Opening" },
      { start: 10, end: 20, words: "because", label: "Why" },
      { start: 20, end: 30, words: "it works", label: "Proof" },
      { start: 30, end: 40, words: "bye", label: "Ending" },
    ];
    const bands = buildTimelineBands(pieces, false);
    expect(bands.length).toBe(4);
    expect(bands.map((b) => b.start)).toEqual([0, 10, 20, 30]);
    expect(bands.map((b) => b.end)).toEqual([10, 20, 30, 40]);
    expect(bands.map((b) => b.name)).toEqual(["Opening", "How it works", "Proof", "Ending"]);
    expect(bands.map((b) => b.color)).toEqual([
      PART_COLORS[0],
      PART_COLORS[1],
      PART_COLORS[2],
      PART_COLORS[3],
    ]);
  });

  it("moves hook first when hookFirst is true", () => {
    const pieces = [
      { start: 0, end: 10, words: "intro", label: "Opening" },
      { start: 10, end: 20, words: "hook", label: "Hook" },
      { start: 20, end: 30, words: "because", label: "Why" },
      { start: 30, end: 40, words: "bye", label: "Ending" },
    ];
    const bands = buildTimelineBands(pieces, true);
    const first = bands[0];
    expect(first.pos).toBe(0);
    expect(first.pieceIndex).toBe(1);
    expect(first.name).toBe("Opening");
    expect(first.movedFirst).toBe(true);
    expect(first.color).toBe(PART_COLORS[0]);
  });

  it("labels unlabeled middle pieces correctly", () => {
    const pieces = [
      { start: 0, end: 10, words: "intro", label: "Opening" },
      { start: 10, end: 20, words: "random stuff" },
      { start: 20, end: 30, words: "The smell is gone completely." },
      { start: 30, end: 40, words: "bye", label: "Ending" },
    ];
    const bands = buildTimelineBands(pieces, false);
    expect(bands[1].name).toBe("Extra piece");
    expect(bands[2].name).toBe("Proof");
  });
});

describe("missingPartLabel", () => {
  it("maps keys to labels", () => {
    expect(missingPartLabel("Why")).toBe("How it works");
    expect(missingPartLabel("Proof")).toBe("Proof");
    expect(missingPartLabel("Ending")).toBe("Ending");
  });
});

describe("bandPixelRect", () => {
  it("keeps a 5-second band at least MIN_BAND_PX wide", () => {
    const pxPerSec = 900 / 461;
    const rect = bandPixelRect({ start: 100, end: 105 }, pxPerSec);
    expect(rect.width).toBeGreaterThanOrEqual(MIN_BAND_PX);
  });
});

describe("zoomRangeForBands", () => {
  it("frames bands with zoom > base and scrollLeft > 0", () => {
    const bands = [{ start: 10, end: 60 }];
    const result = zoomRangeForBands(bands, 461, 900);
    expect(result).not.toBeNull();
    expect(result!.zoom).toBeGreaterThan(900 / 461);
    expect(result!.scrollLeft).toBeGreaterThan(0);
  });

  it("returns null for empty bands", () => {
    expect(zoomRangeForBands([], 461, 900)).toBeNull();
  });
});

describe("dragBandEdge and applyDragToPieces", () => {
  const makeSpans = (): Span[] => [
    { start: 0, end: 10 },
    { start: 10, end: 20 },
    { start: 20, end: 30 },
  ];

  it("dragging end edge of piece 1 changes only piece 1", () => {
    const spans = makeSpans();
    const result = dragBandEdge(spans, 1, "end", 15, 40, []);
    expect(result[0].start).toBe(0);
    expect(result[0].end).toBe(10);
    expect(result[1].start).toBe(10);
    expect(result[1].end).toBe(15);
    expect(result[2].start).toBe(20);
    expect(result[2].end).toBe(30);
  });

  it("cannot cross the next part", () => {
    const spans = makeSpans();
    const resultEnd = dragBandEdge(spans, 0, "end", 25, 40, []);
    expect(resultEnd[0].end).toBe(10);

    const resultStart = dragBandEdge(spans, 1, "start", -5, 40, []);
    expect(resultStart[1].start).toBe(10);
  });

  it("cannot go below minimum length (0.5s)", () => {
    const spans = makeSpans();
    const resultStart = dragBandEdge(spans, 0, "start", 9.9, 40, []);
    expect(resultStart[0].start).toBe(9.5);

    const resultEnd = dragBandEdge(spans, 0, "end", 0.1, 40, []);
    expect(resultEnd[0].end).toBe(0.5);
  });

  it("cannot go below 0 or past videoSeconds", () => {
    const spans = makeSpans();
    const resultStart = dragBandEdge(spans, 0, "start", -10, 40, []);
    expect(resultStart[0].start).toBe(0);

    const resultEnd = dragBandEdge(spans, 2, "end", 50, 40, []);
    expect(resultEnd[2].end).toBe(40);
  });

  it("applyDragToPieces updates start/end while preserving label and words", () => {
    const pieces = [
      { start: 0, end: 10, words: "intro", label: "Opening" },
      { start: 10, end: 20, words: "because", label: "Why" },
    ];
    const nextSpans: Span[] = [
      { start: 0, end: 12 },
      { start: 12, end: 20 },
    ];
    const result = applyDragToPieces(pieces, nextSpans);
    expect(result[0].start).toBe(0);
    expect(result[0].end).toBe(12);
    expect(result[0].label).toBe("Opening");
    expect(result[0].words).toBe("intro");
    expect(result[1].start).toBe(12);
    expect(result[1].end).toBe(20);
    expect(result[1].label).toBe("Why");
    expect(result[1].words).toBe("because");
  });
});

describe("timelinePickStore and out-of-date checks", () => {
  const makeSession = (
    projectId: string,
    snapshot: string,
    bands: { pieceIndex: number }[],
    missing: { part: string; label: string }[]
  ): TimelinePickSession => ({
    projectId,
    snapshot,
    bands: bands as TimelinePickSession["bands"],
    spans: [],
    missing: missing as TimelinePickSession["missing"],
    videoSeconds: 40,
    gaps: [],
    onDragSpans: () => {},
  });

  it("isSessionCurrent returns true when projectId and snapshot match", () => {
    const session = makeSession("p1", "snap1", [], []);
    expect(isSessionCurrent(session, "p1", "snap1")).toBe(true);
  });

  it("isSessionCurrent returns false when snapshot differs", () => {
    const session = makeSession("p1", "snap1", [], []);
    expect(isSessionCurrent(session, "p1", "snap2")).toBe(false);
  });

  it("isSessionCurrent returns false when projectId differs", () => {
    const session = makeSession("p1", "snap1", [], []);
    expect(isSessionCurrent(session, "p2", "snap1")).toBe(false);
  });

  it("isSessionCurrent returns false when session is null", () => {
    expect(isSessionCurrent(null, "p1", "snap1")).toBe(false);
  });

  it("isSessionCurrent returns false when projectId is undefined", () => {
    const session = makeSession("p1", "snap1", [], []);
    expect(isSessionCurrent(session, undefined, "snap1")).toBe(false);
  });

  it("isSessionCurrent returns false when snapshot is empty", () => {
    const session = makeSession("p1", "", [], []);
    expect(isSessionCurrent(session, "p1", "")).toBe(false);
  });

  it("useTimelinePick: setSession, openPiece, openMissing, auto-close, clear", () => {
    const store = useTimelinePick.getState();
    store.clear();

    const session1 = makeSession(
      "p1",
      "snap1",
      [{ pieceIndex: 0 }, { pieceIndex: 1 }],
      [{ part: "Why", label: "How it works" }]
    );
    store.setSession(session1);
    expect(useTimelinePick.getState().session).toBe(session1);

    store.openPiece(1);
    expect(useTimelinePick.getState().openPieceIndex).toBe(1);
    expect(useTimelinePick.getState().openMissingPart).toBeNull();

    store.openMissing("Proof");
    expect(useTimelinePick.getState().openMissingPart).toBe("Proof");
    expect(useTimelinePick.getState().openPieceIndex).toBeNull();

    const session2 = makeSession(
      "p1",
      "snap1",
      [{ pieceIndex: 0 }, { pieceIndex: 1 }],
      [{ part: "Why", label: "How it works" }, { part: "Proof", label: "Proof" }]
    );
    store.setSession(session2);
    expect(useTimelinePick.getState().openMissingPart).toBe("Proof");

    const session3 = makeSession(
      "p1",
      "snap1",
      [{ pieceIndex: 0 }, { pieceIndex: 1 }],
      [{ part: "Why", label: "How it works" }]
    );
    store.setSession(session3);
    expect(useTimelinePick.getState().openMissingPart).toBeNull();

    store.openPiece(1);
    expect(useTimelinePick.getState().openPieceIndex).toBe(1);

    const session4 = makeSession(
      "p1",
      "snap1",
      [{ pieceIndex: 0 }],
      [{ part: "Why", label: "How it works" }]
    );
    store.setSession(session4);
    expect(useTimelinePick.getState().openPieceIndex).toBeNull();

    store.clear();
    expect(useTimelinePick.getState().session).toBeNull();
    expect(useTimelinePick.getState().openPieceIndex).toBeNull();
    expect(useTimelinePick.getState().openMissingPart).toBeNull();
  });

  it("clear with mismatched projectId does nothing", () => {
    const store = useTimelinePick.getState();
    const session = makeSession("p1", "snap1", [{ pieceIndex: 0 }], []);
    store.setSession(session);
    store.openPiece(0);

    store.clear("p2");
    expect(useTimelinePick.getState().session).toBe(session);
    expect(useTimelinePick.getState().openPieceIndex).toBe(0);

    store.clear("p1");
    expect(useTimelinePick.getState().session).toBeNull();
    expect(useTimelinePick.getState().openPieceIndex).toBeNull();
  });
});
