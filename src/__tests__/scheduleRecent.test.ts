import { describe, it, expect } from "vitest";
import { remember, parseRecent, RECENT_MAX, type Recent } from "@/lib/schedule/recent";

describe("remember", () => {
  it("dedupes words ignoring case and outer spaces, newest first", () => {
    const input: Recent = { songs: [], words: ["Sign up"] };
    const result = remember(input, { words: "sign up " });
    expect(result.words).toEqual(["sign up"]);
  });

  it("keeps at most RECENT_MAX words", () => {
    let recent: Recent = { songs: [], words: [] };
    for (let i = 0; i < RECENT_MAX + 3; i++) {
      recent = remember(recent, { words: `word ${i}` });
    }
    expect(recent.words.length).toBe(RECENT_MAX);
    expect(recent.words[0]).toBe(`word ${RECENT_MAX + 2}`);
  });

  it("dedupes songs ignoring case and outer spaces", () => {
    const input: Recent = {
      songs: [{ title: "Song", artist: "Artist" }],
      words: [],
    };
    const result = remember(input, { song: { title: " song ", artist: " ARTIST " } });
    expect(result.songs).toEqual([{ title: "song", artist: "ARTIST" }]);
  });

  it("ignores songs missing title or artist", () => {
    const input: Recent = { songs: [], words: [] };
    const result = remember(input, { song: { title: "Song", artist: "" } });
    expect(result.songs).toEqual([]);
  });

  it("keeps both the song and the words of one Story", () => {
    const result = remember({ songs: [], words: [] }, { song: { title: "S", artist: "A" }, words: "Sign up" });
    expect(result).toEqual({ songs: [{ title: "S", artist: "A" }], words: ["Sign up"] });
  });

  it("ignores empty words", () => {
    const input: Recent = { songs: [], words: ["keep"] };
    const result = remember(input, { words: "   " });
    expect(result.words).toEqual(["keep"]);
  });

  it("does not mutate the input", () => {
    const input: Recent = { songs: [], words: ["a"] };
    remember(input, { words: "b" });
    expect(input.words).toEqual(["a"]);
  });
});

describe("parseRecent", () => {
  it("returns empty lists for null", () => {
    expect(parseRecent(null)).toEqual({ songs: [], words: [] });
  });

  it("returns empty lists for broken JSON", () => {
    expect(parseRecent("{not json")).toEqual({ songs: [], words: [] });
  });

  it("returns empty lists for wrong shape", () => {
    expect(parseRecent("[]")).toEqual({ songs: [], words: [] });
    expect(parseRecent('"str"')).toEqual({ songs: [], words: [] });
  });

  it("drops bad entries", () => {
    const text = JSON.stringify({
      songs: [{ title: "A", artist: "B" }, { title: "X" }, 5, null],
      words: ["ok", 7, "", "  "],
    });
    const result = parseRecent(text);
    expect(result.songs).toEqual([{ title: "A", artist: "B" }]);
    expect(result.words).toEqual(["ok"]);
  });
});
