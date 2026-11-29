import { describe, expect, it } from "vitest";
import {
  MAX_SUGGESTIONS,
  matchingArtist,
  searchSongs,
  songSearchUrl,
  suggestionsFrom,
} from "@/lib/schedule/songSearch";

describe("songSearchUrl", () => {
  it("builds the iTunes search URL from the trimmed artist", () => {
    const url = songSearchUrl(" drake ");
    expect(url).toContain("term=drake&");
    expect(url).toContain("attribute=artistTerm");
  });
});

describe("matchingArtist", () => {
  it("matches exact names ignoring case", () => {
    expect(matchingArtist("Drake", "drake")).toBe("Drake");
  });

  it("matches a part of a joined artist name", () => {
    expect(matchingArtist("Drake & Michael Jackson", "drake")).toBe("Drake");
  });

  it("returns null for an unrelated artist", () => {
    expect(matchingArtist("Trey Songz", "drake")).toBe(null);
  });

  it("matches a prefix", () => {
    expect(matchingArtist("Drake", "dra")).toBe("Drake");
  });

  it("returns null for a blank query", () => {
    expect(matchingArtist("Drake", "  ")).toBe(null);
  });

  it("ignores accents", () => {
    expect(matchingArtist("Beyoncé", "beyonce")).toBe("Beyoncé");
  });
});

describe("suggestionsFrom", () => {
  it("keeps only songs by the typed artist, deduped and quote-normalized", () => {
    const body = {
      results: [
        { trackName: "Hotline Bling", artistName: "Drake" },
        { trackName: "Mr. Wrong (feat. Drake)", artistName: "Mary J. Blige" },
        { trackName: "hotline bling", artistName: "Drake" },
        { trackName: "Don’t Matter To Me", artistName: "Drake & Michael Jackson" },
        { artistName: "Drake" },
      ],
    };
    expect(suggestionsFrom(body, "drake")).toEqual([
      { title: "Hotline Bling", artist: "Drake" },
      { title: "Don't Matter To Me", artist: "Drake" },
    ]);
  });

  it("returns [] for null or missing results", () => {
    expect(suggestionsFrom(null, "drake")).toEqual([]);
    expect(suggestionsFrom({}, "drake")).toEqual([]);
  });

  it("caps results at MAX_SUGGESTIONS", () => {
    const results = Array.from({ length: 20 }, (_, i) => ({
      trackName: `Song ${i}`,
      artistName: "Drake",
    }));
    expect(suggestionsFrom({ results }, "drake")).toHaveLength(MAX_SUGGESTIONS);
  });
});

describe("searchSongs", () => {
  it("resolves suggestions from a successful fetch", async () => {
    const fetcher = (async () =>
      new Response(JSON.stringify({ results: [{ trackName: "Nokia", artistName: "Drake" }] }))) as unknown as typeof fetch;
    const controller = new AbortController();
    await expect(searchSongs("drake", controller.signal, fetcher)).resolves.toEqual([
      { title: "Nokia", artist: "Drake" },
    ]);
  });

  it("rejects when the response is not ok", async () => {
    const fetcher = (async () => new Response("", { status: 403 })) as unknown as typeof fetch;
    const controller = new AbortController();
    await expect(searchSongs("drake", controller.signal, fetcher)).rejects.toThrow();
  });
});
