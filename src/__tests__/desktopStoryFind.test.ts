import { describe, it, expect } from "vitest";
import { findStory } from "../../desktop/lib/storyFind.mjs";

describe("storyFind", () => {
  const clauses = [
    { n: 1, start: 26.0, end: 34.0, text: "So this Purifier has a little fan and then it has a pre -filter and then it has a little pack of odor filtration media.", allowed: true, canOpen: true },
    { n: 2, start: 43.0, end: 50.6, text: "And altogether these are intended to neutralize both ammonia and fecal odors.", allowed: true, canOpen: true },
    { n: 3, start: 70.9, end: 75.6, text: "This little air purifier really works to eliminate the litter box odor.", allowed: true, canOpen: true },
    { n: 4, start: 91.0, end: 93.0, text: "It sounds a bit dramatic to talk about it,", allowed: true, canOpen: true },
    { n: 5, start: 93.1, end: 95.5, text: "but it was extremely noticeable to everyone in the house.", allowed: true, canOpen: true },
    { n: 6, start: 98.0, end: 101.0, text: "And overall, I was just very impressed by this product.", allowed: true, canOpen: true },
  ];

  const opening = { start: 70.9, end: 75.6 };

  it("finds Why, Proof, and Ending correctly", () => {
    const result = findStory(clauses, opening);
    
    expect(result.Why).not.toBeNull();
    expect(result.Why!.start).toBe(26.0);
    
    expect(result.Proof).not.toBeNull();
    expect(result.Proof!.start).toBe(91.0);
    expect(result.Proof!.end).toBe(95.5);
    expect(result.Proof!.text).toContain("It sounds a bit dramatic to talk about it, but it was extremely noticeable to everyone in the house.");
    
    expect(result.Ending).not.toBeNull();
    expect(result.Ending!.start).toBe(98.0);
  });

  it("returns three nulls when no matching lines", () => {
    const emptyClauses = [
      { n: 1, start: 0, end: 1, text: "Hello world.", allowed: true, canOpen: true }
    ];
    const result = findStory(emptyClauses, { start: 0, end: 1 });
    expect(result.Why).toBeNull();
    expect(result.Proof).toBeNull();
    expect(result.Ending).toBeNull();
  });

  it("does not choose a promise as Proof", () => {
    const promiseClauses = [
      { n: 1, start: 50, end: 53, text: "After an hour you should notice a big difference in odor reduction.", allowed: true, canOpen: true },
    ];
    const result = findStory(promiseClauses, null);
    expect(result.Proof).toBeNull();
  });

  it("still chooses a past observation as Proof", () => {
    const observationClauses = [
      { n: 1, start: 50, end: 53, text: "It was extremely noticeable to everyone in the house.", allowed: true, canOpen: true },
    ];
    const result = findStory(observationClauses, null);
    expect(result.Proof).not.toBeNull();
    expect(result.Proof!.text).toContain("It was extremely noticeable to everyone in the house.");
  });

  it("finds Proof for 'was very surprised'", () => {
    const clauses = [
      { n: 1, start: 50, end: 53, text: "I wasn't sure how well it would work, but within the first day I was very surprised by the results.", allowed: true, canOpen: true },
    ];
    const result = findStory(clauses, null);
    expect(result.Proof).not.toBeNull();
  });

  it("finds Proof for 'can't smell'", () => {
    const clauses = [
      { n: 1, start: 50, end: 53, text: "I can't smell the litter box anymore.", allowed: true, canOpen: true },
    ];
    const result = findStory(clauses, null);
    expect(result.Proof).not.toBeNull();
  });

  it("finds Proof for 'couldn't tell'", () => {
    const clauses = [
      { n: 1, start: 50, end: 53, text: "Our guests couldn't tell we have cats.", allowed: true, canOpen: true },
    ];
    const result = findStory(clauses, null);
    expect(result.Proof).not.toBeNull();
  });

  it("finds Proof for 'smell is gone' with 'we've had it'", () => {
    const clauses = [
      { n: 1, start: 50, end: 53, text: "We've had it two weeks and the smell is gone.", allowed: true, canOpen: true },
    ];
    const result = findStory(clauses, null);
    expect(result.Proof).not.toBeNull();
  });

  it("rejects promise 'you should notice'", () => {
    const clauses = [
      { n: 1, start: 50, end: 53, text: "After an hour you should notice a big difference in odor reduction.", allowed: true, canOpen: true },
    ];
    const result = findStory(clauses, null);
    expect(result.Proof).toBeNull();
  });

  it("rejects promise 'you're going to be surprised'", () => {
    const clauses = [
      { n: 1, start: 50, end: 53, text: "You're going to be surprised by the difference.", allowed: true, canOpen: true },
    ];
    const result = findStory(clauses, null);
    expect(result.Proof).toBeNull();
  });

  it("rejects promise 'it will make'", () => {
    const clauses = [
      { n: 1, start: 50, end: 53, text: "It will make a noticeable difference for everyone.", allowed: true, canOpen: true },
    ];
    const result = findStory(clauses, null);
    expect(result.Proof).toBeNull();
  });
});
