import { describe, expect, it } from "vitest";
import {
  CHECK_EVIDENCE,
  KIND_LABEL,
  OPENING_EVIDENCE,
  type EvidencePoint,
} from "@/lib/coach/hookEvidence";
import type { CheckId } from "@/lib/coach/hookDetail";

const ALL_CHECK_IDS: CheckId[] = ["face", "captions", "words", "sound"];

function allPoints(): EvidencePoint[] {
  const points: EvidencePoint[] = [];
  for (const id of ALL_CHECK_IDS) {
    points.push(...CHECK_EVIDENCE[id]);
  }
  points.push(...OPENING_EVIDENCE.length);
  points.push(...OPENING_EVIDENCE.pattern);
  points.push(...OPENING_EVIDENCE.title);
  return points;
}

describe("coach hook evidence", () => {
  it("every CheckId has at least one evidence point", () => {
    for (const id of ALL_CHECK_IDS) {
      expect(CHECK_EVIDENCE[id].length).toBeGreaterThan(0);
    }
  });

  it("every point has non-empty text, non-empty source, and a valid kind", () => {
    for (const point of allPoints()) {
      expect(point.text.length).toBeGreaterThan(0);
      expect(point.source.length).toBeGreaterThan(0);
      expect(point.kind in KIND_LABEL).toBe(true);
    }
  });

  it("every check without data or advice has at least one ours point", () => {
    for (const id of ALL_CHECK_IDS) {
      const points = CHECK_EVIDENCE[id];
      const hasDataOrAdvice = points.some(
        (p) => p.kind === "data" || p.kind === "advice",
      );
      if (!hasDataOrAdvice) {
        expect(points.some((p) => p.kind === "ours")).toBe(true);
      }
    }
  });

  it("no text or source contains Ray or Lau (case-insensitive word match)", () => {
    const wordRegex = /\b(ray|lau)\b/i;
    for (const point of allPoints()) {
      expect(wordRegex.test(point.text)).toBe(false);
      expect(wordRegex.test(point.source)).toBe(false);
    }
  });

  it("every Aubrium data point's text mentions viral", () => {
    for (const point of allPoints()) {
      if (point.kind === "data" && point.source.startsWith("Aubrium")) {
        expect(point.text.toLowerCase()).toContain("viral");
      }
    }
  });
});
