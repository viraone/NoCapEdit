import { describe, it, expect } from "vitest";
import { checkReady, publishLeft, leftLine } from "@/lib/coach/publishLeft";

describe("checkReady", () => {
  it("returns false when tiktok has unticked reminders", () => {
    expect(
      checkReady({
        tiktok: true,
        cover: false,
        words: false,
        itemsKnown: true,
        warn: 0,
        untickedReminders: 9,
      })
    ).toBe(false);
  });

  it("returns true when not tiktok even with unticked reminders", () => {
    expect(
      checkReady({
        tiktok: false,
        cover: false,
        words: false,
        itemsKnown: true,
        warn: 0,
        untickedReminders: 9,
      })
    ).toBe(true);
  });

  it("returns false when items are not known", () => {
    expect(
      checkReady({
        tiktok: true,
        cover: false,
        words: false,
        itemsKnown: false,
        warn: 0,
        untickedReminders: 0,
      })
    ).toBe(false);
  });

  it("returns false when there are warnings", () => {
    expect(
      checkReady({
        tiktok: true,
        cover: false,
        words: false,
        itemsKnown: true,
        warn: 1,
        untickedReminders: 0,
      })
    ).toBe(false);
  });

  it("returns true when all checks pass", () => {
    expect(
      checkReady({
        tiktok: true,
        cover: false,
        words: false,
        itemsKnown: true,
        warn: 0,
        untickedReminders: 0,
      })
    ).toBe(true);
  });
});

describe("publishLeft", () => {
  it("lists cover, caption and tick boxes for tiktok", () => {
    expect(
      publishLeft({
        tiktok: true,
        cover: false,
        words: false,
        itemsKnown: true,
        warn: 0,
        untickedReminders: 9,
      })
    ).toEqual([
      "Pick a cover",
      "Write the caption",
      "Tick 9 boxes in Before you post",
    ]);
  });

  it("uses singular for 1 problem", () => {
    expect(
      publishLeft({
        tiktok: false,
        cover: true,
        words: true,
        itemsKnown: true,
        warn: 1,
        untickedReminders: 0,
      })
    ).toEqual(["Fix 1 problem"]);
  });

  it("uses plural for multiple problems", () => {
    expect(
      publishLeft({
        tiktok: false,
        cover: true,
        words: true,
        itemsKnown: true,
        warn: 3,
        untickedReminders: 0,
      })
    ).toEqual(["Fix 3 problems"]);
  });

  it("uses singular for 1 box", () => {
    expect(
      publishLeft({
        tiktok: true,
        cover: true,
        words: true,
        itemsKnown: true,
        warn: 0,
        untickedReminders: 1,
      })
    ).toEqual(["Tick 1 box in Before you post"]);
  });

  it("uses plural for multiple boxes", () => {
    expect(
      publishLeft({
        tiktok: true,
        cover: true,
        words: true,
        itemsKnown: true,
        warn: 0,
        untickedReminders: 9,
      })
    ).toEqual(["Tick 9 boxes in Before you post"]);
  });

  it("never adds tick entry for non-tiktok", () => {
    expect(
      publishLeft({
        tiktok: false,
        cover: true,
        words: true,
        itemsKnown: true,
        warn: 0,
        untickedReminders: 9,
      })
    ).toEqual([]);
  });

  it("itemsKnown false adds nothing by itself", () => {
    expect(
      publishLeft({
        tiktok: false,
        cover: true,
        words: true,
        itemsKnown: false,
        warn: 0,
        untickedReminders: 0,
      })
    ).toEqual([]);
  });

  it("returns empty array when nothing is left", () => {
    expect(
      publishLeft({
        tiktok: true,
        cover: true,
        words: true,
        itemsKnown: true,
        warn: 0,
        untickedReminders: 0,
      })
    ).toEqual([]);
  });
});

describe("leftLine", () => {
  it("returns empty string for no entries", () => {
    expect(leftLine([])).toBe("");
  });

  it("uses singular for one entry", () => {
    expect(leftLine(["Pick a cover"])).toBe("1 thing left: Pick a cover");
  });

  it("uses plural and joins with middle dot for three entries", () => {
    expect(
      leftLine([
        "Pick a cover",
        "Write the caption",
        "Tick 9 boxes in Before you post",
      ])
    ).toBe(
      "3 things left: Pick a cover · Write the caption · Tick 9 boxes in Before you post"
    );
  });
});
