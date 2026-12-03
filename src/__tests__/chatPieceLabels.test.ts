import { describe, expect, it } from "vitest";
import { pieceLabel, stepTime } from "@/lib/chat/pieceLabels";
import type { VideoProject } from "@/lib/models/project";
import type { TimelinePiece } from "@/lib/chat/timelineModel";

function makePiece(overrides: Partial<TimelinePiece> & { name: string; start: number; end: number; number: number }): TimelinePiece {
  return {
    clipId: "c",
    still: false,
    clip: {} as unknown as TimelinePiece["clip"],
    ...overrides,
  } as unknown as TimelinePiece;
}

function makeProject(overlays: unknown[] = []): VideoProject {
  return { overlays } as unknown as VideoProject;
}

function nameTag(text: string, start: number, end: number, y = 0.62, background = "#ffffff", color = "#000000") {
  return {
    kind: "text",
    variant: "title",
    text,
    start,
    end,
    y,
    background,
    color,
  };
}

describe("pieceLabel", () => {
  it("returns the name tag text when it overlaps at least half the piece", () => {
    const piece = makePiece({ name: "clip-a", number: 1, start: 0, end: 4 });
    const project = makeProject([nameTag("Jane Doe", 1, 3)]);
    expect(pieceLabel(project, piece, [piece])).toBe("Jane Doe");
  });

  it("collapses newlines and whitespace in the tag text", () => {
    const piece = makePiece({ name: "clip-a", number: 1, start: 0, end: 4 });
    const project = makeProject([nameTag("Jane\n  Doe", 0, 4)]);
    expect(pieceLabel(project, piece, [piece])).toBe("Jane Doe");
  });

  it("ignores a name tag covering less than half the piece", () => {
    const piece = makePiece({ name: "clip-a", number: 1, start: 0, end: 4 });
    const project = makeProject([nameTag("Jane Doe", 0, 1)]);
    expect(pieceLabel(project, piece, [piece])).toBe("clip-a");
  });

  it("ignores a white-on-black title (wrong colors)", () => {
    const piece = makePiece({ name: "clip-a", number: 1, start: 0, end: 4 });
    const project = makeProject([nameTag("Jane Doe", 0, 4, 0.62, "#000000", "#ffffff")]);
    expect(pieceLabel(project, piece, [piece])).toBe("clip-a");
  });

  it("ignores a tag with empty text", () => {
    const piece = makePiece({ name: "clip-a", number: 1, start: 0, end: 4 });
    const project = makeProject([nameTag("   ", 0, 4)]);
    expect(pieceLabel(project, piece, [piece])).toBe("clip-a");
  });

  it("picks the longest overlap among several tags", () => {
    const piece = makePiece({ name: "clip-a", number: 1, start: 0, end: 4 });
    const project = makeProject([
      nameTag("Short", 0, 2.5),
      nameTag("Longer Name", 1, 4),
    ]);
    expect(pieceLabel(project, piece, [piece])).toBe("Longer Name");
  });

  it("returns 'Opening photo' for photo-1 as the first piece", () => {
    const p1 = makePiece({ name: "photo-1", number: 1, start: 0, end: 2 });
    const p2 = makePiece({ name: "clip-b", number: 2, start: 2, end: 4 });
    expect(pieceLabel(makeProject(), p1, [p1, p2])).toBe("Opening photo");
  });

  it("returns 'Closing photo' for a photo as the last piece", () => {
    const p1 = makePiece({ name: "clip-a", number: 1, start: 0, end: 2 });
    const p2 = makePiece({ name: "photo-3.mp4", number: 2, start: 2, end: 4 });
    expect(pieceLabel(makeProject(), p2, [p1, p2])).toBe("Closing photo");
  });

  it("returns 'Photo' for a photo that is neither first nor last", () => {
    const p1 = makePiece({ name: "clip-a", number: 1, start: 0, end: 2 });
    const p2 = makePiece({ name: "photo-2", number: 2, start: 2, end: 4 });
    const p3 = makePiece({ name: "clip-c", number: 3, start: 4, end: 6 });
    expect(pieceLabel(makeProject(), p2, [p1, p2, p3])).toBe("Photo");
  });

  it("returns 'Moment N' for moment-N names", () => {
    const p = makePiece({ name: "moment-4", number: 1, start: 0, end: 2 });
    expect(pieceLabel(makeProject(), p, [p])).toBe("Moment 4");
  });

  it("returns 'Moment N' for moment-N with extension", () => {
    const p = makePiece({ name: "moment-7.mp4", number: 1, start: 0, end: 2 });
    expect(pieceLabel(makeProject(), p, [p])).toBe("Moment 7");
  });

  it("returns the name unchanged for other names", () => {
    const p = makePiece({ name: "interview-1", number: 1, start: 0, end: 2 });
    expect(pieceLabel(makeProject(), p, [p])).toBe("interview-1");
  });
});

describe("stepTime", () => {
  const pieces = [
    makePiece({ name: "a", number: 1, start: 0, end: 2 }),
    makePiece({ name: "b", number: 2, start: 2, end: 5.5 }),
    makePiece({ name: "c", number: 3, start: 5.5, end: 8 }),
  ];

  it("returns t unchanged when there are no pieces", () => {
    expect(stepTime([], 3, 1)).toBe(3);
    expect(stepTime([], 3, -1)).toBe(3);
  });

  it("direction 1: start of first piece after t + 0.05", () => {
    expect(stepTime(pieces, 0, 1)).toBe(2);
  });

  it("direction 1: returns t when no piece starts after t + 0.05", () => {
    expect(stepTime(pieces, 6, 1)).toBe(6);
  });

  it("direction -1: more than 1s into current piece returns its start", () => {
    expect(stepTime(pieces, 3.5, -1)).toBe(2);
  });

  it("direction -1: within 1s of current piece start returns previous piece start", () => {
    expect(stepTime(pieces, 2.4, -1)).toBe(0);
  });

  it("direction -1: at first piece start stays at first piece start", () => {
    expect(stepTime(pieces, 0, -1)).toBe(0);
  });

  it("direction -1: never below first piece start", () => {
    expect(stepTime(pieces, 0.5, -1)).toBe(0);
  });
});
