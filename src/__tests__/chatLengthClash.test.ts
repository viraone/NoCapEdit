import { describe, expect, it } from "vitest";
import {
  askedLengthOf,
  keptAfter,
  lengthClash,
  clashLine,
  withTrimStep,
  type LengthClash,
} from "@/lib/chat/lengthClash";
import type { PlanStep } from "@/lib/chat/wholeEdit";

describe("askedLengthOf", () => {
  it("returns null for non-object entries", () => {
    expect(askedLengthOf(null)).toBeNull();
    expect(askedLengthOf(undefined)).toBeNull();
    expect(askedLengthOf(40)).toBeNull();
    expect(askedLengthOf("40")).toBeNull();
  });

  it("returns null when asked_length is missing", () => {
    expect(askedLengthOf({})).toBeNull();
  });

  it("reads a finite number within range", () => {
    expect(askedLengthOf({ asked_length: 40 })).toBe(40);
    expect(askedLengthOf({ asked_length: 35.4 })).toBe(35);
    expect(askedLengthOf({ asked_length: 35.6 })).toBe(36);
    expect(askedLengthOf({ asked_length: 5 })).toBe(5);
    expect(askedLengthOf({ asked_length: 600 })).toBe(600);
  });

  it("returns null for numbers out of range", () => {
    expect(askedLengthOf({ asked_length: 3 })).toBeNull();
    expect(askedLengthOf({ asked_length: 900 })).toBeNull();
    expect(askedLengthOf({ asked_length: 4 })).toBeNull();
    expect(askedLengthOf({ asked_length: 601 })).toBeNull();
  });

  it("returns null for non-finite numbers", () => {
    expect(askedLengthOf({ asked_length: Infinity })).toBeNull();
    expect(askedLengthOf({ asked_length: NaN })).toBeNull();
  });

  it("reads a string holding only a number", () => {
    expect(askedLengthOf({ asked_length: "40" })).toBe(40);
    expect(askedLengthOf({ asked_length: " 40 " })).toBe(40);
    expect(askedLengthOf({ asked_length: "35.5" })).toBe(36);
  });

  it("returns null for non-numeric strings", () => {
    expect(askedLengthOf({ asked_length: "forty" })).toBeNull();
    expect(askedLengthOf({ asked_length: "35-40" })).toBeNull();
    expect(askedLengthOf({ asked_length: "" })).toBeNull();
  });
});

describe("keptAfter", () => {
  it("subtracts the summed length of cut ranges", () => {
    expect(keptAfter(100, [{ from: 10, to: 20 }])).toBe(90);
    expect(keptAfter(100, [{ from: 10, to: 20 }, { from: 30, to: 45 }])).toBe(75);
  });

  it("never goes below 0", () => {
    expect(keptAfter(10, [{ from: 0, to: 20 }])).toBe(0);
  });

  it("returns total when no ranges", () => {
    expect(keptAfter(50, [])).toBe(50);
  });
});

describe("lengthClash", () => {
  it("returns null when asked is null", () => {
    expect(lengthClash(null, 76)).toBeNull();
  });

  it("returns null when kept is close enough", () => {
    expect(lengthClash(40, 44)).toBeNull();
    expect(lengthClash(40, 45)).toBeNull();
  });

  it("returns a clash when kept exceeds threshold", () => {
    expect(lengthClash(40, 76.3)).toEqual({ asked: 40, kept: 76 });
    expect(lengthClash(40, 46)).toEqual({ asked: 40, kept: 46 });
  });
});

describe("clashLine", () => {
  const base: LengthClash = { asked: 40, kept: 76 };

  it("formats no choice", () => {
    expect(clashLine(base)).toBe(
      "You asked for about 40 seconds, but the parts you listed add up to about 76 seconds. As it stands the video will be about 76 seconds, a little less once pauses are cut."
    );
  });

  it("formats keep choice", () => {
    expect(clashLine({ ...base, choice: "keep" })).toBe(
      "You asked for about 40 seconds. Keeping the parts you listed: about 76 seconds."
    );
  });

  it("formats trim choice", () => {
    expect(clashLine({ ...base, choice: "trim" })).toBe(
      "The parts you listed add up to about 76 seconds, so a step was added that cuts them down to the best 40 seconds."
    );
  });
});

describe("withTrimStep", () => {
  const step = (type: string): PlanStep => ({
    kind: "deferred",
    type,
    summary: "s",
    raw: { type },
  });

  it("returns steps unchanged if fit_length already exists", () => {
    const steps = [step("keep_time"), step("fit_length")];
    expect(withTrimStep(steps, 40)).toBe(steps);
  });

  it("returns steps unchanged if no keep_time", () => {
    const steps = [step("make_captions"), step("format")];
    expect(withTrimStep(steps, 40)).toBe(steps);
  });

  it("inserts trim step after keep_time when no filler/pause steps follow", () => {
    const steps = [step("make_captions"), step("keep_time"), step("format")];
    const result = withTrimStep(steps, 40);
    expect(result.length).toBe(4);
    expect(result[2].raw.type).toBe("fit_length");
    expect(result[3].raw.type).toBe("format");
  });

  it("skips cut_fillers and tighten_pauses before inserting", () => {
    const steps = [
      step("make_captions"),
      step("keep_time"),
      step("cut_fillers"),
      step("tighten_pauses"),
      step("format"),
    ];
    const result = withTrimStep(steps, 40);
    expect(result.length).toBe(6);
    expect(result[4].raw.type).toBe("fit_length");
    expect(result[5].raw.type).toBe("format");
  });

  it("inserts at end if keep_time is last", () => {
    const steps = [step("make_captions"), step("keep_time")];
    const result = withTrimStep(steps, 40);
    expect(result.length).toBe(3);
    expect(result[2].raw.type).toBe("fit_length");
  });
});
