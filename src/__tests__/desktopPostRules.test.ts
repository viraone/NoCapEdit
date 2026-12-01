import { describe, expect, it } from "vitest";
import { parsePostWanted, queueFileText, parsePostQueue, CAPTION_MAX } from "../../desktop/lib/postRules.mjs";
import { emptyQueue, newItem, parseQueue, parseWanted } from "../../desktop/lib/schedule.mjs";

const NOW = 1_800_000_000_000;

function makeStoryItem() {
  const wanted = parseWanted({ at: NOW + 3600_000 }, NOW);
  if (!wanted.ok) throw new Error("bad story wanted");
  return newItem("story1", "name", "picture", wanted.value, NOW);
}

function makePostItem() {
  const wanted = parsePostWanted(
    {
      at: NOW + 3600_000,
      options: {
        caption: "A line\n\nSecond @rickshawseattle #Seattle",
        location: "Rickshaw Restaurant and Lounge",
        music: { title: "Timber", artist: "Pitbull" },
      },
    },
    NOW,
  );
  if (!wanted.ok) throw new Error("bad post wanted");
  return newItem("post1", "name", "picture", wanted.value, NOW);
}

describe("parsePostWanted", () => {
  it("accepts a full post and keeps caption/location/music exactly", () => {
    const result = parsePostWanted(
      {
        at: NOW + 3600_000,
        options: {
          caption: "A line\n\nSecond @rickshawseattle #Seattle",
          location: "Rickshaw Restaurant and Lounge",
          music: { title: "Timber", artist: "Pitbull" },
        },
      },
      NOW,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect((result.value as { kind?: string }).kind).toBe("post");
    expect(result.value.options.caption).toBe("A line\n\nSecond @rickshawseattle #Seattle");
    expect(result.value.options.location).toBe("Rickshaw Restaurant and Lounge");
    expect(result.value.options.music).toEqual({ title: "Timber", artist: "Pitbull" });
    expect(result.value.highlight).toBe("");
    expect(result.value.options.linkUrl).toBe("");
    expect(result.value.options.mentions).toEqual([]);
    expect(result.value.options.mute).toBe(false);
  });

  it("empties highlight, linkUrl, overlay, mentions, mute", () => {
    const result = parsePostWanted(
      {
        at: NOW + 3600_000,
        highlight: "Trip",
        options: {
          linkUrl: "example.com",
          overlay: "hi",
          mentions: ["@x"],
          mute: true,
        },
      },
      NOW,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.highlight).toBe("");
    expect(result.value.options.linkUrl).toBe("");
    expect(result.value.options.overlay).toBe("");
    expect(result.value.options.mentions).toEqual([]);
    expect(result.value.options.mute).toBe(false);
  });

  it("normalizes CRLF and trims caption", () => {
    const result = parsePostWanted(
      { at: NOW + 3600_000, options: { caption: "  a\r\nb  " } },
      NOW,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.options.caption).toBe("a\nb");
  });

  it("rejects emoji in caption", () => {
    const result = parsePostWanted(
      { at: NOW + 3600_000, options: { caption: "hi 😀" } },
      NOW,
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.why).toContain("😀");
  });

  it("accepts curly apostrophe", () => {
    const result = parsePostWanted(
      { at: NOW + 3600_000, options: { caption: "it’s" } },
      NOW,
    );
    expect(result.ok).toBe(true);
  });

  it("rejects caption longer than CAPTION_MAX", () => {
    const result = parsePostWanted(
      { at: NOW + 3600_000, options: { caption: "x".repeat(CAPTION_MAX + 1) } },
      NOW,
    );
    expect(result.ok).toBe(false);
  });

  it("rejects song title without artist", () => {
    const result = parsePostWanted(
      { at: NOW + 3600_000, options: { music: { title: "Song", artist: "  " } } },
      NOW,
    );
    expect(result.ok).toBe(false);
  });

  it("rejects past time", () => {
    const result = parsePostWanted({ at: NOW - 1000 }, NOW);
    expect(result.ok).toBe(false);
  });
});

describe("queueFileText", () => {
  it("has no posts key for empty queue and round-trips", () => {
    const text = queueFileText(emptyQueue());
    expect(text).not.toContain("posts");
    expect(JSON.parse(text)).toEqual(emptyQueue());
  });
});

describe("parsePostQueue", () => {
  it("splits story and post into items and posts keys", () => {
    const story = makeStoryItem();
    const post = makePostItem();
    const queue = { ...emptyQueue(), items: [story, post] };
    const text = queueFileText(queue);
    const raw = JSON.parse(text);
    expect(raw.items.length).toBe(1);
    expect(raw.items[0].id).toBe("story1");
    expect(raw.posts.length).toBe(1);
    expect(raw.posts[0].id).toBe("post1");

    const parsed = parsePostQueue(text);
    expect(parsed).not.toBeNull();
    if (!parsed) return;
    expect(parsed.items.length).toBe(2);
    const parsedPost = parsed.items.find((i) => i.id === "post1");
    const parsedStory = parsed.items.find((i) => i.id === "story1");
    expect((parsedPost as { kind?: string }).kind).toBe("post");
    expect(parsedPost?.options.caption).toBe("A line\n\nSecond @rickshawseattle #Seattle");
    expect(parsedPost?.options.location).toBe("Rickshaw Restaurant and Lounge");
    expect(parsedPost?.options.music).toEqual({ title: "Timber", artist: "Pitbull" });
    expect((parsedStory as { kind?: string }).kind).toBeUndefined();

    const old = parseQueue(text);
    expect(old?.items.length).toBe(1);
    expect(old?.items[0].id).toBe("story1");
  });

  it("story-only text equals parseQueue", () => {
    const story = makeStoryItem();
    const queue = { ...emptyQueue(), items: [story] };
    const text = queueFileText(queue);
    expect(parsePostQueue(text)).toEqual(parseQueue(text));
  });

  it("returns null on nonsense", () => {
    expect(parsePostQueue("nonsense")).toBeNull();
  });
});
