import { describe, expect, it } from "vitest";
import { parseLastPost, postProblem, postWanted, startFields } from "@/lib/schedule/postForm";
import type { ScheduledItem } from "@/lib/schedule/scheduleBridge";
import { toLocalInput } from "@/lib/schedule/scheduleForm";

const NOW = Date.UTC(2024, 0, 1, 12, 0, 0);

function item(over: Partial<ScheduledItem> = {}): ScheduledItem {
  return {
    id: "x",
    name: "f.mp4",
    source: "picture",
    status: "scheduled",
    note: "",
    details: [],
    maybePosted: false,
    createdAt: 0,
    finishedAt: null,
    thumb: "",
    at: NOW,
    audience: "story",
    highlight: "",
    options: {
      mute: false,
      overlay: "",
      overlayAt: "middle",
      linkUrl: "",
      linkLabel: "",
      linkAt: "bottom",
      music: null,
      mentions: [],
    },
    ...over,
  };
}

describe("parseLastPost", () => {
  it("reads good JSON", () => {
    expect(parseLastPost(JSON.stringify({ caption: "hi", location: "here" }))).toEqual({ caption: "hi", location: "here" });
  });
  it("gives empty strings for broken input", () => {
    expect(parseLastPost(null)).toEqual({ caption: "", location: "" });
    expect(parseLastPost("{oops")).toEqual({ caption: "", location: "" });
    expect(parseLastPost(JSON.stringify({ caption: 5 }))).toEqual({ caption: "", location: "" });
  });
});

describe("startFields", () => {
  it("new post uses last post and next hour", () => {
    const f = startFields(null, { caption: "c", location: "l" }, NOW);
    expect(f.caption).toBe("c");
    expect(f.location).toBe("l");
    expect(f.musicTitle).toBe("");
    expect(f.musicArtist).toBe("");
    expect(f.atText).toBe(toLocalInput(NOW + 3600_000));
  });
  it("changing post copies the item", () => {
    const it = item({
      at: NOW,
      options: {
        mute: false,
        overlay: "",
        overlayAt: "middle",
        linkUrl: "",
        linkLabel: "",
        linkAt: "bottom",
        music: { title: "T", artist: "A" },
        mentions: [],
        caption: "cap",
        location: "loc",
      },
    });
    const f = startFields(it, { caption: "x", location: "y" }, NOW);
    expect(f.atText).toBe(toLocalInput(NOW));
    expect(f.caption).toBe("cap");
    expect(f.location).toBe("loc");
    expect(f.musicTitle).toBe("T");
    expect(f.musicArtist).toBe("A");
  });
});

describe("postProblem", () => {
  const ok = { atText: toLocalInput(NOW + 3600_000), caption: "", location: "", musicTitle: "", musicArtist: "" };

  it("rejects a past time", () => {
    expect(postProblem({ ...ok, atText: toLocalInput(NOW - 1000) }, NOW)).toBe("Pick a time in the future.");
  });
  it("rejects a half-filled song", () => {
    expect(postProblem({ ...ok, musicTitle: "T" }, NOW)).toBe("Type both the song and the artist.");
    expect(postProblem({ ...ok, musicArtist: "A" }, NOW)).toBe("Type both the song and the artist.");
    expect(postProblem({ ...ok, musicTitle: "T", musicArtist: "A" }, NOW)).toBeNull();
  });
  it("lists an emoji once", () => {
    const msg = postProblem({ ...ok, caption: "hi 😀😀" }, NOW);
    expect(msg).toContain("😀");
    expect(msg).toBe("The phone cannot type 😀. Take it out.");
  });
  it("accepts a curly apostrophe", () => {
    expect(postProblem({ ...ok, caption: "it’s fine" }, NOW)).toBeNull();
  });
});

describe("postWanted", () => {
  it("keeps blank lines and nulls empty music", () => {
    const w = postWanted({ atText: toLocalInput(NOW + 3600_000), caption: "a\n\nb", location: "  x  ", musicTitle: "  ", musicArtist: "  " });
    expect(w.kind).toBe("post");
    expect(w.options.caption).toBe("a\n\nb");
    expect(w.options.location).toBe("x");
    expect(w.options.music).toBeNull();
  });
});
