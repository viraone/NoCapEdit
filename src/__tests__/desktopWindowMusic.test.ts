import { describe, expect, it, vi } from "vitest";

const shownSongMock = vi.hoisted(() => vi.fn());
const walkPostMock = vi.hoisted(() => vi.fn());

vi.mock("../../desktop/lib/postWalk.mjs", () => ({
  walkPost: walkPostMock,
  findRow: async (
    phone: { look: () => Promise<{ id: string; text: string }[]> },
    match: (n: { id: string; text: string }) => boolean,
  ) => {
    const nodes = await phone.look();
    const hit = nodes.find(match);
    return hit ? { hit, nodes } : null;
  },
  need: vi.fn(),
  safeTap: vi.fn(),
}));

vi.mock("../../desktop/lib/postTags.mjs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../desktop/lib/postTags.mjs")>();
  return { ...actual, tagPeople: vi.fn(async () => ({ tagged: [], missed: [], extra: [] })) };
});

vi.mock("../../desktop/lib/windowMusic.mjs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../desktop/lib/windowMusic.mjs")>();
  return { ...actual, shownSong: shownSongMock };
});

import { preparePost, sharePrepared, windowPostWanted } from "../../desktop/lib/windowPost.mjs";

function makePhone() {
  const nodes = [
    { id: "action_bar_textview_title", text: "New post", desc: "", x: 1, y: 1 },
    { id: "share_footer_button", text: "", desc: "", x: 1, y: 1 },
    { id: "caption_input_text_view", text: "Hi", desc: "", x: 1, y: 1 },
  ];
  return {
    look: async () => nodes,
    scroll: async () => {},
    wait: async () => {},
    cancelled: () => false,
    step: () => {},
    open: async () => {},
    share: vi.fn(async () => ({ shared: true })),
  };
}

describe("windowPostWanted music", () => {
  it("has music when both song and artist given", () => {
    const r = windowPostWanted({ caption: "Hi", song: "Timber", artist: "Pitbull" });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.music).toEqual({ title: "Timber", artist: "Pitbull" });
  });

  it("has no music key when neither given", () => {
    const r = windowPostWanted({ caption: "Hi" });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).not.toHaveProperty("music");
  });

  it("refuses only song", () => {
    const r = windowPostWanted({ caption: "Hi", song: "Timber" });
    expect(r).toEqual({ ok: false, why: "Type both the song and the artist." });
  });

  it("refuses only artist", () => {
    const r = windowPostWanted({ caption: "Hi", artist: "Pitbull" });
    expect(r).toEqual({ ok: false, why: "Type both the song and the artist." });
  });
});

describe("preparePost music", () => {
  it("passes music to walkPost", async () => {
    walkPostMock.mockResolvedValue({ ready: true, why: "", notes: [] });
    shownSongMock.mockResolvedValue("Timber\nPitbull");
    const phone = makePhone();
    await preparePost(phone as never, { caption: "Hi", location: "", people: [], music: { title: "Timber", artist: "Pitbull" } });
    expect(walkPostMock).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ music: { title: "Timber", artist: "Pitbull" } }));
  });

  it("passes null when no music", async () => {
    walkPostMock.mockResolvedValue({ ready: true, why: "", notes: [] });
    const phone = makePhone();
    await preparePost(phone as never, { caption: "Hi", location: "", people: [] });
    expect(walkPostMock).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ music: null }));
  });

  it("adds problem when shownSong returns empty", async () => {
    walkPostMock.mockResolvedValue({ ready: true, why: "", notes: [] });
    shownSongMock.mockResolvedValue("");
    const phone = makePhone();
    const r = await preparePost(phone as never, { caption: "Hi", location: "", people: [], music: { title: "Timber", artist: "Pitbull" } });
    expect(r.problems).toContain("The song could not be read back. Check it in the phone panel before sharing.");
  });
});

describe("sharePrepared music", () => {
  it("shares when shownSong matches", async () => {
    shownSongMock.mockResolvedValue("Timber\nPitbull");
    const phone = makePhone();
    const r = await sharePrepared(phone as never, { caption: "Hi", location: "", people: [], music: { title: "Timber", artist: "Pitbull" }, shownSong: "Timber\nPitbull" });
    expect(r.shared).toBe(true);
    expect(phone.share).toHaveBeenCalledTimes(1);
  });

  it("does not share when shownSong differs", async () => {
    shownSongMock.mockResolvedValue("Other\nArtist");
    const phone = makePhone();
    const r = await sharePrepared(phone as never, { caption: "Hi", location: "", people: [], music: { title: "Timber", artist: "Pitbull" }, shownSong: "Timber\nPitbull" });
    expect(r.shared).toBe(false);
    expect(phone.share).not.toHaveBeenCalled();
  });

  it("does not share when shownSong returns empty", async () => {
    shownSongMock.mockResolvedValue("");
    const phone = makePhone();
    const r = await sharePrepared(phone as never, { caption: "Hi", location: "", people: [], music: { title: "Timber", artist: "Pitbull" }, shownSong: "Timber\nPitbull" });
    expect(r.shared).toBe(false);
    expect(phone.share).not.toHaveBeenCalled();
  });

  it("does not share when wanted.shownSong is missing", async () => {
    shownSongMock.mockResolvedValue("Timber\nPitbull");
    const phone = makePhone();
    const r = await sharePrepared(phone as never, { caption: "Hi", location: "", people: [], music: { title: "Timber", artist: "Pitbull" } });
    expect(r.shared).toBe(false);
    expect(phone.share).not.toHaveBeenCalled();
  });

  it("never calls shownSong with no music", async () => {
    shownSongMock.mockClear();
    const phone = makePhone();
    await sharePrepared(phone as never, { caption: "Hi", location: "", people: [] });
    expect(shownSongMock).not.toHaveBeenCalled();
  });
});
