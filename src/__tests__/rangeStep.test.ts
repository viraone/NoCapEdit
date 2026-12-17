import { describe, it, expect } from "vitest";
import { rangeStep } from "@/lib/edit/rangeStep";

describe("rangeStep", () => {
  it("returns continue when time is inside [from, to)", () => {
    expect(rangeStep(5, 0, 10, false)).toBe("continue");
  });

  it("returns pause when time == to and loop is false", () => {
    expect(rangeStep(10, 0, 10, false)).toBe("pause");
  });

  it("returns seek to from when time > to and loop is true", () => {
    expect(rangeStep(11, 0, 10, true)).toEqual({ seek: 0 });
  });

  it("returns continue when time is 0.3 before from", () => {
    expect(rangeStep(4.7, 5, 10, false)).toBe("continue");
  });

  it("returns pause when time is 0.6 before from", () => {
    expect(rangeStep(4.4, 5, 10, false)).toBe("pause");
  });

  it("returns continue when time == from", () => {
    expect(rangeStep(5, 5, 10, false)).toBe("continue");
  });
});
