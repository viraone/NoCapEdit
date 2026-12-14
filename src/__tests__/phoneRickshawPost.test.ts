import { describe, expect, it } from "vitest";
import {
  cleanHandle,
  dateWarning,
  dateWords,
  peopleWith,
  showCaption,
  showFriday,
  type Comic,
} from "@/lib/phone/rickshawPost";

const c = (name: string, billing: Comic["billing"], handle: string): Comic => ({ name, billing, city: "", handle });

describe("phone rickshaw post", () => {
  const fri = showFriday(new Date(2026, 11, 13));

  it("finds the next friday", () => {
    expect(fri.getDate()).toBe(18);
  });

  it("formats the date", () => {
    expect(dateWords(new Date(2026, 11, 18))).toBe("December 18th");
  });

  it("warns on flyer mismatch", () => {
    expect(dateWarning(null, fri)).toBe("");
    expect(dateWarning({ month: 12, day: 17 }, fri)).toBe(
      "The flyer says December 17th, but this Friday is December 18th.",
    );
  });

  it("cleans handles", () => {
    expect(cleanHandle("@Name")).toBe("name");
    expect(cleanHandle("https://www.instagram.com/name/?hl=en")).toBe("name");
    expect(cleanHandle("two words")).toBeNull();
  });

  it("builds the caption", () => {
    const comics = [c("Head", "headliner", "a"), c("F1", "feature", "b"), c("F2", "feature", "c"), c("F3", "feature", "d")];
    const cap = showCaption(comics, fri, () => 0)!;
    expect(cap.split("\n")[0]).toBe(
      "Rickshaw Read the Room Comedy Show is back. @a headlines, @b, @c, and @d feature.",
    );
  });

  it("prints empty-handle feature by name", () => {
    const comics = [c("Head", "headliner", "a"), c("No Handle", "feature", "")];
    const cap = showCaption(comics, fri, () => 0)!;
    expect(cap.split("\n")[0]).toContain("No Handle");
    expect(cap.split("\n")[0]).not.toContain("@No");
  });

  it("returns null for invalid lineups", () => {
    expect(showCaption([c("F", "feature", "a")], fri, () => 0)).toBeNull();
    expect(showCaption([c("H1", "headliner", "a"), c("H2", "headliner", "b")], fri, () => 0)).toBeNull();
    expect(showCaption([c("H", "headliner", "bad handle")], fri, () => 0)).toBeNull();
    expect(showCaption([c("H", "headliner", "a"), c("F", "feature", "a")], fri, () => 0)).toBeNull();
  });

  it("merges people box", () => {
    const out = peopleWith("@sam @old.one ", ["new_one"], ["old.one"]);
    expect(out).toContain("@sam");
    expect(out).toContain("@new_one");
    expect(out).not.toContain("@old.one");
  });
});
