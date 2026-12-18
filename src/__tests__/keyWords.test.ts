import { describe, it, expect } from "vitest";
import { keyWordsRequest, readKeyWords } from "../../desktop/lib/keyWords.mjs";

describe("keyWordsRequest", () => {
  it("numbers the captions", () => {
    const texts = ["Hello world", "Foo bar"];
    const messages = keyWordsRequest(texts);
    expect(messages[1].content).toContain("1. Hello world");
    expect(messages[1].content).toContain("2. Foo bar");
  });
});

describe("readKeyWords", () => {
  it("reads a fenced JSON reply", () => {
    const texts = ["Hello world", "Foo bar"];
    const reply = '```json\n{"1":"Hello"}\n```';
    const result = readKeyWords(reply, texts);
    expect(result[0]).toEqual({ text: "Hello", index: 0 });
    expect(result[1]).toBeNull();
  });

  it("gives null when word is not in caption", () => {
    const texts = ["Hello world"];
    const reply = '{"1":"Missing"}';
    const result = readKeyWords(reply, texts);
    expect(result[0]).toBeNull();
  });

  it("gives null for filler word", () => {
    const texts = ["the cat"];
    const reply = '{"1":"the"}';
    const result = readKeyWords(reply, texts);
    expect(result[0]).toBeNull();
  });

  it("gives the word's place in its own caption", () => {
    const result = readKeyWords('{"2":"sixty"}', ["Hello world", "It costs Sixty, today"]);
    expect(result[1]).toEqual({ text: "Sixty", index: 2 });
  });

  it("strips punctuation and keeps casing", () => {
    const texts = ["Hello, world!"];
    const reply = '{"1":"Hello"}';
    const result = readKeyWords(reply, texts);
    expect(result[0]).toEqual({ text: "Hello", index: 0 });
  });

  it("gives all nulls for garbage reply", () => {
    const texts = ["Hello world", "Foo bar"];
    const reply = "not json";
    const result = readKeyWords(reply, texts);
    expect(result).toEqual([null, null]);
  });
});
