// @vitest-environment node
import { describe, it, expect } from "vitest";
import { swipeRisks, RiskInput } from "@/lib/coach/swipeRisk";

describe("swipeRisks", () => {
  it("A: detects dead air", () => {
    const input: RiskInput = {
      duration: 10,
      pieces: [],
      cues: [],
      loudness: [1, 1, 0.1, 0.1, 0.1, 0.1, 1, 1],
      step: 1,
      laughs: null,
    };
    const risks = swipeRisks(input);
    expect(risks.length).toBe(1);
    expect(risks[0].why).toContain("Dead air");
    expect(risks[0].start).toBe(2);
    expect(risks[0].end).toBe(6);
  });

  it("B: detects still picture", () => {
    const input: RiskInput = {
      duration: 10,
      pieces: [{ start: 1, end: 5, still: true }],
      cues: [],
      loudness: null,
      step: 1,
      laughs: null,
    };
    const risks = swipeRisks(input);
    expect(risks.length).toBe(1);
    expect(risks[0].why).toContain("still picture");
    expect(risks[0].start).toBe(1);
    expect(risks[0].end).toBe(5);
  });

  it("C: detects nobody talking", () => {
    const input: RiskInput = {
      duration: 10,
      pieces: [],
      cues: [{ start: 0, end: 2 }, { start: 8, end: 10 }],
      loudness: null,
      step: 1,
      laughs: null,
    };
    const risks = swipeRisks(input);
    expect(risks.length).toBe(1);
    expect(risks[0].why).toContain("Nobody talks");
    expect(risks[0].start).toBe(2);
    expect(risks[0].end).toBe(8);
  });

  it("C: laugh in gap removes risk", () => {
    const input: RiskInput = {
      duration: 10,
      pieces: [],
      cues: [{ start: 0, end: 2 }, { start: 8, end: 10 }],
      loudness: null,
      step: 1,
      laughs: [5],
    };
    const risks = swipeRisks(input);
    expect(risks.length).toBe(0);
  });

  it("no cues means no C", () => {
    const input: RiskInput = {
      duration: 10,
      pieces: [],
      cues: [],
      loudness: null,
      step: 1,
      laughs: null,
    };
    const risks = swipeRisks(input);
    expect(risks.length).toBe(0);
  });

  it("overlap keeps the longer", () => {
    const input: RiskInput = {
      duration: 20,
      pieces: [{ start: 0, end: 18, still: true }],
      cues: [{ start: 0, end: 2 }, { start: 18, end: 20 }],
      loudness: null,
      step: 1,
      laughs: null,
    };
    const risks = swipeRisks(input);
    expect(risks.length).toBe(1);
    expect(risks[0].why).toContain("still picture");
  });

  it("A: nearLaugh suppresses dead air", () => {
    const input: RiskInput = {
      duration: 50,
      pieces: [],
      cues: [],
      loudness: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 1, 1, 1],
      step: 1,
      laughs: null,
      laughter: [{ start: 39, end: 40 }],
    };
    const risks = swipeRisks(input);
    expect(risks.length).toBe(0);
  });

  it("A: nearLaugh suppresses dead air starting 1s after laugh", () => {
    const input: RiskInput = {
      duration: 50,
      pieces: [],
      cues: [],
      loudness: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 1, 1],
      step: 1,
      laughs: null,
      laughter: [{ start: 39, end: 40 }],
    };
    const risks = swipeRisks(input);
    expect(risks.length).toBe(0);
  });

  it("A: nearLaugh does not suppress dead air starting 3s after laugh", () => {
    const input: RiskInput = {
      duration: 50,
      pieces: [],
      cues: [],
      loudness: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1],
      step: 1,
      laughs: null,
      laughter: [{ start: 39, end: 40 }],
    };
    const risks = swipeRisks(input);
    expect(risks.length).toBe(1);
    expect(risks[0].why).toContain("Dead air");
  });

  it("C: nearLaugh suppresses nobody talking", () => {
    const input: RiskInput = {
      duration: 10,
      pieces: [],
      cues: [{ start: 0, end: 2 }, { start: 8, end: 10 }],
      loudness: null,
      step: 1,
      laughs: null,
      laughter: [{ start: 1, end: 2 }],
    };
    const risks = swipeRisks(input);
    expect(risks.length).toBe(0);
  });
});
