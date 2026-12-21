import { describe, expect, it } from "vitest";
import { looksLikeVerdict } from "@/lib/coach/verdictRule";

describe("looksLikeVerdict", () => {
  it("returns true for verdict lines", () => {
    expect(looksLikeVerdict("And overall, I was just very impressed by this product.")).toBe(true);
    expect(looksLikeVerdict("I would highly recommend it.")).toBe(true);
    expect(looksLikeVerdict("I'm a big fan.")).toBe(true);
    expect(looksLikeVerdict("Honestly it's worth every penny.")).toBe(true);
    expect(looksLikeVerdict("It works great and I love it.")).toBe(true);
  });

  it("returns false for non-verdict lines", () => {
    expect(looksLikeVerdict("To learn more, please visit us at PurifiedAir.com.")).toBe(false);
    expect(looksLikeVerdict("Click the link in my bio.")).toBe(false);
    expect(looksLikeVerdict("Use code SAVE10 for a discount.")).toBe(false);
    expect(looksLikeVerdict("We use 2.5 pounds of activated carbon.")).toBe(false);
    expect(looksLikeVerdict("My friend has three cats.")).toBe(false);
  });

  it("returns false when a call to action wins over an opinion word", () => {
    expect(looksLikeVerdict("I highly recommend you visit our website.")).toBe(false);
  });
});
