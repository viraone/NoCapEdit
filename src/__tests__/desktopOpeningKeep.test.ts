import { describe, expect, it } from "vitest";
import { ruleProduct, saysWorks, needsNameLine, worksLine, namesProduct } from "../../desktop/lib/openingLine.mjs";
import { brokenRules } from "@/lib/coach/ruleCheck";

describe("ruleProduct", () => {
  it("is true for texts that name the product", () => {
    expect(ruleProduct("She got this new type of filter for the litter box.")).toBe(true);
    expect(ruleProduct("The purifier is small.")).toBe(true);
    expect(ruleProduct("This little thing sits on top.")).toBe(true);
  });

  it("is false for texts that do not name the product", () => {
    expect(ruleProduct("Yeah, it is great.")).toBe(false);
  });
});

describe("saysWorks", () => {
  it("is true for texts that say the product works", () => {
    expect(saysWorks("Yeah, it works.")).toBe(true);
    expect(saysWorks("The smell is gone.")).toBe(true);
    expect(saysWorks("No more odor.")).toBe(true);
  });

  it("is false for texts that do not say the product works", () => {
    expect(saysWorks("It is a powerful yet quiet unit.")).toBe(false);
  });
});

describe("needsNameLine", () => {
  it("is false when the opening has both product and result", () => {
    expect(needsNameLine("She got this new filter. Yeah, it works. I cannot smell anything now.")).toBe(false);
  });

  it("is false when the opening says the result", () => {
    expect(needsNameLine("Yeah, it works.")).toBe(false);
  });

  it("is false when the opening names the product", () => {
    expect(needsNameLine("She got this new filter.")).toBe(false);
  });

  it("is true when the opening has nothing the rule asks for", () => {
    expect(needsNameLine("My cat is called Biscuit.")).toBe(true);
    expect(needsNameLine("")).toBe(true);
  });
});

describe("agreement with the card's rule", () => {
  const texts = [
    "She got this new filter. Yeah, it works.",
    "Yeah, it works.",
    "She got this new filter.",
    "My cat is called Biscuit.",
    "The purifier stops the smell.",
    "This little unit is quiet.",
  ];

  for (const text of texts) {
    it(`agrees for "${text}"`, () => {
      const broken = brokenRules({ words: text, seconds: 5, label: "Hook" }).some((b) => b.id === "opening");
      expect(broken).toBe(!(ruleProduct(text) && saysWorks(text)));
    });
  }
});

describe("worksLine", () => {
  it("returns a clause that names the product and says it works", () => {
    const clause = {
      n: 1,
      start: 0,
      end: 6,
      text: "So apparently she got this new type of filter that attaches to the top of the covered litter box, completely gets rid of the smell.",
      allowed: true,
      canOpen: true,
    };
    expect(worksLine([clause])).toBe(clause);
  });

  it("returns null for a clause that says it works but does not name the product", () => {
    const clause = {
      n: 1,
      start: 0,
      end: 2,
      text: "Yeah, it works.",
      allowed: true,
      canOpen: true,
    };
    expect(worksLine([clause])).toBeNull();
  });
});

describe("namesProduct", () => {
  it("is true for texts that name the product", () => {
    expect(namesProduct("She got this new type of filter")).toBe(true);
  });

  it("is false for texts that do not name the product", () => {
    expect(namesProduct("My friend has three cats.")).toBe(false);
  });
});
