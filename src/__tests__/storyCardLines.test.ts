import { describe, expect, it } from "vitest";
import { storyCardLines } from "@/lib/chat/storyCardLines";
import { STORY_DEFAULTS } from "@/lib/phone/storyChoices";

describe("storyCardLines", () => {
  it("covers all saved choices (song, link, highlight + cover)", () => {
    const choices = {
      ...STORY_DEFAULTS,
      musicTitle: "Fly",
      musicArtist: "Sugar Ray",
      linkUrl: "https://stagetimepnw.tapandlaunch.com/",
      linkLabel: "SIGN UP OPEN NOW!",
      linkAt: "bottom" as const,
      overlayAt: "top" as const,
      highlight: "FEEL GOOD",
      cover: true,
      addToHighlight: true,
      audience: "story" as const,
      mute: false,
    };
    const ask = { words: null, song: null };
    const lines = storyCardLines(choices, ask);

    expect(lines).toEqual([
      'Song: "Fly" by Sugar Ray, with the video\'s own sound off',
      'Link sticker: "SIGN UP OPEN NOW!" to stagetimepnw.tapandlaunch.com (bottom)',
      "Words on the picture: none",
      'Highlight: adds to "FEEL GOOD" and puts a new cover on it, which shows on your profile',
    ]);
  });

  it("STORY_DEFAULTS with no ask produces 4 lines", () => {
    const choices = { ...STORY_DEFAULTS };
    const ask = { words: null, song: null };
    const lines = storyCardLines(choices, ask);

    expect(lines.length).toBe(4);
    expect(lines).toEqual([
      "Song: none added from Instagram",
      "Link sticker: none",
      "Words on the picture: none",
      "Highlight: not added to one",
    ]);
  });

  it("the ask's song and words win over saved choices", () => {
    const choices = {
      ...STORY_DEFAULTS,
      musicTitle: "Saved Song",
      musicArtist: "Saved Artist",
    };
    const ask = {
      words: "Tonight 7 PM",
      song: { title: "Ask Song", artist: "Ask Artist" },
    };
    const lines = storyCardLines(choices, ask);

    expect(lines[0]).toBe('Song: "Ask Song" by Ask Artist, with the video\'s own sound off');
    expect(lines[2]).toBe('Words on the picture: "Tonight 7 PM" (top)');
  });

  it("title without artist counts as no song", () => {
    const choices = {
      ...STORY_DEFAULTS,
      musicTitle: "Fly",
      musicArtist: "",
    };
    const ask = { words: null, song: null };
    const lines = storyCardLines(choices, ask);

    expect(lines[0]).toBe("Song: none added from Instagram");
  });

  it("addToHighlight false with a highlight name", () => {
    const choices = {
      ...STORY_DEFAULTS,
      highlight: "FEEL GOOD",
      addToHighlight: false,
    };
    const ask = { words: null, song: null };
    const lines = storyCardLines(choices, ask);

    expect(lines[3]).toBe("Highlight: not added to one");
  });

  it("close friends", () => {
    const choices = {
      ...STORY_DEFAULTS,
      audience: "close" as const,
    };
    const ask = { words: null, song: null };
    const lines = storyCardLines(choices, ask);

    expect(lines[4]).toBe("Shared with: Close Friends only");
  });
});
