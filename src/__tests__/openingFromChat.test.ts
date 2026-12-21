import { describe, expect, it } from "vitest";
import type { BestPart } from "@/lib/chat/chatBridge";
import {
  openingFromChat,
  OPENING_DONE,
  OPENING_NO_PICK,
  OPENING_VIDEO_CHANGED,
} from "@/lib/coach/openingFromChat";

const PICK: BestPart = {
  start: 0,
  end: 30,
  why: "",
  words: "",
  checks: [],
  pieces: [
    { start: 47, end: 53, words: "She got this new kind of filter", label: undefined },
    { start: 70, end: 79, words: "The unit is powerful yet quiet.", label: "Hook" },
    { start: 101, end: 107, words: "The others use a weak fan.", label: "Why" },
  ],
};

const ASK = { start: 59, end: 61, words: "Yeah, it works." };

describe("openingFromChat", () => {
  it("null pick returns NO_PICK", () => {
    expect(openingFromChat(ASK, null, 0, false)).toEqual({
      ok: false,
      notice: OPENING_NO_PICK,
    });
  });

  it("empty pieces returns NO_PICK", () => {
    expect(openingFromChat(ASK, { ...PICK, pieces: [] }, 0, false)).toEqual({
      ok: false,
      notice: OPENING_NO_PICK,
    });
  });

  it("videoChanged returns VIDEO_CHANGED", () => {
    expect(openingFromChat(ASK, PICK, 1, true)).toEqual({
      ok: false,
      notice: OPENING_VIDEO_CHANGED,
    });
  });

  it("valid pick returns DONE with correct pieces", () => {
    const r = openingFromChat(ASK, PICK, 1, false);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.notice).toBe(OPENING_DONE);
      expect(r.cleanStart).toBe(59);
      expect(r.pieces).toHaveLength(3);
      expect(r.pieces[0]).toMatchObject({
        start: 59,
        end: 61,
        words: "Yeah, it works.",
        label: "Hook",
      });
      expect(r.pieces.some((p) => p.start === 70)).toBe(false);
      expect(r.pieces.some((p) => p.start === 47)).toBe(true);
      expect(r.pieces.some((p) => p.start === 101)).toBe(true);
      expect(r.pieces.filter((p) => p.label === "Hook")).toHaveLength(1);
    }
  });

  it("out of range index uses 0", () => {
    const r = openingFromChat(ASK, PICK, 9, false);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.pieces[0].start).toBe(59);
      expect(r.pieces.some((p) => p.start === 47)).toBe(false);
      expect(r.pieces.some((p) => p.start === 70)).toBe(true);
    }
  });

  it("OPENING_DONE contains Use these pieces", () => {
    expect(OPENING_DONE).toContain("Use these pieces");
  });
});
