import { describe, expect, it } from "vitest";
import {
  MAX_SUGGESTIONS,
  matchingArtist,
  previewFrom,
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

describe("previewFrom", () => {
  it("matches when artistName contains the wanted artist", () => {
    const json = {
      results: [
        { trackName: "Timber (feat. Ke$ha)", artistName: "Pitbull", previewUrl: "https://example.com/clip.mp3" },
      ],
    };
    const result = previewFrom(json, "Timber", "Pitbull");
    expect(result).not.toBeNull();
    expect(result!.artistDiffers).toBe(false);
    expect(result!.url).toBe("https://example.com/clip.mp3");
  });

  it("matches with artistDiffers when wanted artist only appears in track name", () => {
    const json = {
      results: [
        { trackName: "Timber (feat. Ke$ha)", artistName: "Pitbull", previewUrl: "https://example.com/clip.mp3" },
      ],
    };
    const result = previewFrom(json, "Timber", "Kesha");
    expect(result).not.toBeNull();
    expect(result!.artistDiffers).toBe(true);
  });

  it("returns null when neither artistName nor trackName contains the wanted artist", () => {
    const json = {
      results: [
        { trackName: "Timber (feat. Ke$ha)", artistName: "Pitbull", previewUrl: "https://example.com/clip.mp3" },
      ],
    };
    expect(previewFrom(json, "Timber", "Adele")).toBeNull();
  });

  it("skips results without previewUrl", () => {
    const json = {
      results: [
        { trackName: "Timber", artistName: "Pitbull" },
        { trackName: "Timber", artistName: "Pitbull", previewUrl: "https://example.com/clip.mp3" },
      ],
    };
    const result = previewFrom(json, "Timber", "Pitbull");
    expect(result).not.toBeNull();
    expect(result!.url).toBe("https://example.com/clip.mp3");
  });

  it("returns null for junk input", () => {
    expect(previewFrom(null, "Timber", "Pitbull")).toBeNull();
    expect(previewFrom({}, "Timber", "Pitbull")).toBeNull();
    expect(previewFrom({ results: "not an array" }, "Timber", "Pitbull")).toBeNull();
    expect(previewFrom({ results: [null, 42, "string"] }, "Timber", "Pitbull")).toBeNull();
  });

  it("warns when the wanted artist is not the first name Apple lists", () => {
    const json = { results: [{ trackName: "Timber", artistName: "Pitbull & Kesha", previewUrl: "https://example.com/a.m4a" }] };
    expect(previewFrom(json, "Timber", "Kesha")!.artistDiffers).toBe(true);
    expect(previewFrom(json, "Timber", "Pitbull")!.artistDiffers).toBe(false);
  });

  it("handles non-Latin scripts and empty normalized inputs", () => {
    const json = {
      results: [
        { trackName: "ผู้สาวขาเลาะ", artistName: "ลำไย", previewUrl: "https://example.com/a.m4a" },
      ],
    };
    expect(previewFrom(json, "เต่างอย", "จินตหรา")).toBeNull();
    const match = previewFrom(json, "ผู้สาวขาเลาะ", "ลำไย");
    expect(match).not.toBeNull();
    expect(match!.artistDiffers).toBe(false);
    expect(previewFrom(json, "!!!", "???")).toBeNull();
  });
});
