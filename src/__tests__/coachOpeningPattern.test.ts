import { describe, it, expect } from "vitest";
import { PostResult } from "@/lib/coach/postResults";
import { isQuestionHook } from "@/lib/coach/questionHook";
import { openingPatternFacts } from "@/lib/coach/openingPattern";

function makePost(overrides: Partial<PostResult> = {}): PostResult {
  return {
    id: "1",
    projectId: null,
    name: "Post",
    hook: "",
    postedAt: "",
    lengthSec: null,
    views: null,
    reach: null,
    avgWatchSec: null,
    skipPercent: null,
    likes: null,
    comments: null,
    sends: null,
    saves: null,
    follows: null,
    savedAt: "2026-12-03",
    ...overrides,
  };
}

describe("isQuestionHook", () => {
  it("detects a ? hook", () => {
    expect(isQuestionHook("Do you ever?")).toBe(true);
  });
  it("detects Do you ever", () => {
    expect(isQuestionHook("Do you ever wonder")).toBe(true);
  });
  it("returns false for When I got my citizenship", () => {
    expect(isQuestionHook("When I got my citizenship")).toBe(false);
  });
  it("returns false for empty", () => {
    expect(isQuestionHook("")).toBe(false);
  });
});

describe("openingPatternFacts", () => {
  it("returns the finding with 2 question + 2 other posts", () => {
    const posts = [
      makePost({ id: "1", hook: "Do you ever?", reach: 100, sends: 10 }),
      makePost({ id: "2", hook: "Why do you?", reach: 100, sends: 12 }),
      makePost({ id: "3", hook: "Just a statement", reach: 100, sends: 5 }),
      makePost({ id: "4", hook: "Another one", reach: 100, sends: 6 }),
    ];
    const result = openingPatternFacts(posts);
    expect(result).toContain("posts that opened with a question did better than posts that opened another way");
    expect(result).toContain("Sends per 100 viewers");
  });

  it("is absent with only 1 question post", () => {
    const posts = [
      makePost({ id: "1", hook: "Do you ever?", reach: 100, sends: 10 }),
      makePost({ id: "2", hook: "Just a statement", reach: 100, sends: 5 }),
      makePost({ id: "3", hook: "Another one", reach: 100, sends: 6 }),
    ];
    expect(openingPatternFacts(posts)).toBe("");
  });

  it("returns the sentence for questions doing better", () => {
    const posts = [
      makePost({ id: "1", hook: "Do you ever?", reach: 100, sends: 10 }),
      makePost({ id: "2", hook: "Why do you?", reach: 100, sends: 12 }),
      makePost({ id: "3", hook: "Just a statement", reach: 100, sends: 5 }),
      makePost({ id: "4", hook: "Another one", reach: 100, sends: 6 }),
    ];
    const result = openingPatternFacts(posts);
    expect(result).toBe(
      "A pattern in this creator's own past posts, not a promise: posts that opened with a question did better than posts that opened another way (Sends per 100 viewers: 11 against 5.5, 2 posts against 2). When you suggest opening words, you may use that kind.",
    );
  });

  it("returns empty string when equal", () => {
    const posts = [
      makePost({ id: "1", hook: "Do you ever?", reach: 100, sends: 10 }),
      makePost({ id: "2", hook: "Why do you?", reach: 100, sends: 10 }),
      makePost({ id: "3", hook: "Just a statement", reach: 100, sends: 10 }),
      makePost({ id: "4", hook: "Another one", reach: 100, sends: 10 }),
    ];
    expect(openingPatternFacts(posts)).toBe("");
  });

  it("returns empty string with no posts", () => {
    expect(openingPatternFacts([])).toBe("");
  });
});
