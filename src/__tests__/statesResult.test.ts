import { describe, it, expect } from "vitest";
import { statesResult } from "@/lib/coach/statesResult";

describe("statesResult", () => {
  it("returns true for 'The box doesn't smell anymore.'", () => {
    expect(statesResult("The box doesn't smell anymore.")).toBe(true);
  });

  it("returns true for 'I can't smell it.'", () => {
    expect(statesResult("I can't smell it.")).toBe(true);
  });

  it("returns true for 'It was noticeable to everyone.'", () => {
    expect(statesResult("It was noticeable to everyone.")).toBe(true);
  });

  it("returns false for 'We have three cats.'", () => {
    expect(statesResult("We have three cats.")).toBe(false);
  });

  it("returns false for 'I set an alarm or it gets really horrible without stinking.'", () => {
    expect(statesResult("I set an alarm or it gets really horrible without stinking.")).toBe(false);
  });

  it("returns false for 'You'll be surprised.'", () => {
    expect(statesResult("You'll be surprised.")).toBe(false);
  });

  it("returns false for 'I did not notice anything.'", () => {
    expect(statesResult("I did not notice anything.")).toBe(false);
  });

  it("returns false for 'You're going to notice a difference.'", () => {
    expect(statesResult("You're going to notice a difference.")).toBe(false);
  });

  it("returns false for 'It's going to make the smell noticeable.'", () => {
    expect(statesResult("It's going to make the smell noticeable.")).toBe(false);
  });

  it("returns true for 'It was extremely noticeable to everyone in the house.'", () => {
    expect(statesResult("It was extremely noticeable to everyone in the house.")).toBe(true);
  });
});
