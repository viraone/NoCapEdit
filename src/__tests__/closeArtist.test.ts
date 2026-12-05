import { describe, expect, it } from "vitest";
import { closeArtist } from "@/lib/schedule/closeArtist";
import { suggestionsFrom } from "@/lib/schedule/songSearch";

describe("closeArtist", () => {
  it("matches 2Pac with extra c", () => {
    expect(closeArtist("2Pac", "2pacc")).toBe("2Pac");
  });

  it("matches 2Pac with k instead of c", () => {
    expect(closeArtist("2Pac", "2pak")).toBe("2Pac");
  });

  it("matches Drake with Darke", () => {
    expect(closeArtist("Drake", "Darke")).toBe("Drake");
  });

  it("matches part of a combined artist name", () => {
    expect(closeArtist("Keyshia Cole & 2Pac", "2pacc")).toBe("2Pac");
  });

  it("rejects two slips away", () => {
    expect(closeArtist("2Pac", "2paccc")).toBeNull();
  });

  it("matches Sia with Siaa (typed has 4 letters)", () => {
    expect(closeArtist("Sia", "Siaa")).toBe("Sia");
  });

  it("rejects typed name too short", () => {
    expect(closeArtist("Sia", "Sir")).toBeNull();
  });
});

describe("suggestionsFrom with closeArtist fallback", () => {
  it("lists songs with artist 2Pac when typed is 2pacc", () => {
    const body = {
      results: [
        { trackName: "California Love", artistName: "2Pac" },
        { trackName: "Changes", artistName: "2Pac" },
      ],
    };
    const suggestions = suggestionsFrom(body, "2pacc");
    expect(suggestions.length).toBeGreaterThan(0);
    expect(suggestions.every((s) => s.artist === "2Pac")).toBe(true);
  });

  it("lists only exact match when one result matches exactly and another is one slip away", () => {
    const body = {
      results: [
        { trackName: "Song A", artistName: "2pacc" },
        { trackName: "Song B", artistName: "2Pac" },
      ],
    };
    const suggestions = suggestionsFrom(body, "2pacc");
    expect(suggestions.length).toBe(1);
    expect(suggestions[0].title).toBe("Song A");
    expect(suggestions[0].artist).toBe("2pacc");
  });

  it("returns empty for unrelated artists", () => {
    const body = {
      results: [
        { trackName: "Song A", artistName: "Drake" },
        { trackName: "Song B", artistName: "Sia" },
      ],
    };
    const suggestions = suggestionsFrom(body, "2pacc");
    expect(suggestions).toEqual([]);
  });
});
