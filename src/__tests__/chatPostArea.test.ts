import { describe, expect, it, vi } from "vitest";
import { createClip, createProject } from "@/lib/models/project";
import { planPost, applyPost, WORDS_MAX, CAPTION_MAX } from "@/lib/chat/areas/postArea";
import { useChatPost, isFreshPost, CHAT_POST_FRESH_MS, CHAT_POST_TAKE_MS } from "@/lib/phone/chatPost";
const makeProject = () => { const p = createProject({ name: "t" }); p.clips = [{ ...createClip({ assetId: "a", name: "A", duration: 20, width: 1080, height: 1920, hasAudio: true }), id: "A" }]; p.formatId = "ig-story"; return p; };

describe("post_story from the chat", () => {
  it("1. planPost with open type returns null", () => {
    const r = planPost(makeProject(), { type: "open" });
    expect(r).toBeNull();
  });

  it("2. post_story with no extras", () => {
    const r = planPost(makeProject(), { type: "post_story" });
    if (!r || !("change" in r)) throw new Error("no change");
    if (r.change.type !== "post_story") throw new Error("not a story");
    expect(r.change.words).toBeNull();
    expect(r.change.song).toBeNull();
    expect(r.change.summary).toContain("POST to Instagram as a Story now, on your real account");
    expect(applyPost(makeProject(), r.change)).toBe(false);
  });

  it("3. post_story with song and words", () => {
    const r = planPost(makeProject(), { type: "post_story", song: " Timber ", artist: "Pitbull", words: " TONIGHT 8PM " });
    if (!r || !("change" in r)) throw new Error("no change");
    if (r.change.type !== "post_story") throw new Error("not a story");
    expect(r.change.song).toEqual({ title: "Timber", artist: "Pitbull" });
    expect(r.change.words).toBe("TONIGHT 8PM");
    expect(r.change.summary).toContain('with the song "Timber" by Pitbull');
    expect(r.change.summary).toContain('with the words "TONIGHT 8PM"');
  });

  it("4. song without artist is refused", () => {
    const r = planPost(makeProject(), { type: "post_story", song: "Timber" });
    expect(r).toEqual({ refused: "A song needs both its title and its artist." });
  });

  it("4b. artist without song is refused", () => {
    const r = planPost(makeProject(), { type: "post_story", artist: "Pitbull" });
    expect(r).toEqual({ refused: "A song needs both its title and its artist." });
  });

  it("5. words too long is refused", () => {
    const r = planPost(makeProject(), { type: "post_story", words: "x".repeat(WORDS_MAX + 1) });
    expect(r).toEqual({ refused: `The words on the picture can be up to ${WORDS_MAX} characters.` });
  });

  it("6. non-plain characters in words is refused", () => {
    const r = planPost(makeProject(), { type: "post_story", words: "caf\u00e9 night" });
    expect(r).toEqual({ refused: "Use plain keyboard characters for the words and the song." });
  });

  it("7. no clips is refused", () => {
    const r = planPost({ ...makeProject(), clips: [] }, { type: "post_story" });
    expect(r).toEqual({ refused: "There is no video to post yet." });
  });

  it("8. tiktok project is refused", () => {
    const r = planPost({ ...makeProject(), formatId: "tiktok" }, { type: "post_story" });
    expect(r).toEqual({ refused: "This video is set up for TikTok, so the chat does not post it to Instagram." });
  });

  it("saved song suppresses the silence warning", () => {
    vi.stubGlobal("localStorage", { getItem: () => JSON.stringify({ musicTitle: "Fly", musicArtist: "Sugar Ray" }) });
    const p = makeProject();
    p.music = { assetId: "m", name: "m", duration: 10, volume: 1, fadeIn: 0, fadeOut: 0, startOffset: 0, loop: false };
    const r = planPost(p, { type: "post_story" });
    if (!r || !("change" in r)) throw new Error("no change");
    expect(r.change.summary).not.toContain("may silence");
    vi.unstubAllGlobals();
  });

  it("saved title without artist still warns", () => {
    vi.stubGlobal("localStorage", { getItem: () => JSON.stringify({ musicTitle: "Fly", musicArtist: "" }) });
    const p = makeProject();
    p.music = { assetId: "m", name: "m", duration: 10, volume: 1, fadeIn: 0, fadeOut: 0, startOffset: 0, loop: false };
    const r = planPost(p, { type: "post_story" });
    if (!r || !("change" in r)) throw new Error("no change");
    expect(r.change.summary).toContain("may silence");
    vi.unstubAllGlobals();
  });
});

describe("post_reel from the chat", () => {
  it("R1. planPost with a caption", () => {
    const r = planPost(makeProject(), { type: "post_reel", caption: "  Friday night at the club  " });
    if (!r || !("change" in r)) throw new Error("no change");
    if (r.change.type !== "post_reel") throw new Error("not a reel");
    expect(r.change.caption).toBe("Friday night at the club");
    expect(r.change.summary).toContain("POST to Instagram as a Reel now, on your real account");
    expect(r.change.summary).toContain('with the caption "Friday night at the club"');
    expect(applyPost(makeProject(), r.change)).toBe(false);
  });

  it("R2. no caption", () => {
    const r = planPost(makeProject(), { type: "post_reel" });
    if (!r || !("change" in r)) throw new Error("no change");
    if (r.change.type !== "post_reel") throw new Error("not a reel");
    expect(r.change.caption).toBe("");
    expect(r.change.summary).toContain("with no caption");
  });

  it("R3. a new line in the caption is allowed", () => {
    const r = planPost(makeProject(), { type: "post_reel", caption: "Line one\nLine two" });
    if (!r || !("change" in r)) throw new Error("no change");
    if (r.change.type !== "post_reel") throw new Error("not a reel");
    expect(r.change.caption).toBe("Line one\nLine two");
  });

  it("R4. caption too long is refused", () => {
    const r = planPost(makeProject(), { type: "post_reel", caption: "x".repeat(CAPTION_MAX + 1) });
    expect(r).toEqual({ refused: `The caption can be up to ${CAPTION_MAX} characters from the chat.` });
  });

  it("R5. non-plain characters in the caption is refused", () => {
    const r = planPost(makeProject(), { type: "post_reel", caption: "caf\u00e9" });
    expect(r).toEqual({ refused: "Use plain keyboard characters for the caption." });
  });

  it("R6. tiktok project is refused", () => {
    const r = planPost({ ...makeProject(), formatId: "tiktok" }, { type: "post_reel" });
    expect(r).toEqual({ refused: "This video is set up for TikTok, so the chat does not post it to Instagram." });
  });

  it("R6b. no clips is refused", () => {
    const r = planPost({ ...makeProject(), clips: [] }, { type: "post_reel" });
    expect(r).toEqual({ refused: "There is no video to post yet." });
  });
});

describe("the request the Story window takes", () => {
  it("9. not allowed yet", () => {
    useChatPost.getState().drop();
    useChatPost.getState().ask({ kind: "story", words: "HI", song: null }, 1000);
    expect(useChatPost.getState().request?.at).toBe(1000);
    expect(useChatPost.getState().take("story", 1000)).toBeNull();
    expect(useChatPost.getState().request).not.toBeNull();
  });

  it("9a. allowed then taken once", () => {
    useChatPost.getState().drop();
    useChatPost.getState().ask({ kind: "story", words: "HI", song: null }, 1000);
    const req = useChatPost.getState().request;
    if (!req) throw new Error("no request");
    useChatPost.getState().allow(req, 2000);
    expect(useChatPost.getState().request?.allowedAt).toBe(2000);
    expect(useChatPost.getState().take("story", 2500)).toEqual({ kind: "story", words: "HI", song: null });
    expect(useChatPost.getState().take("story", 2500)).toBeNull();
    expect(useChatPost.getState().request).toBeNull();
  });

  it("9b. wrong kind is left alone", () => {
    useChatPost.getState().drop();
    useChatPost.getState().ask({ kind: "reel", caption: "HI" }, 1000);
    const req = useChatPost.getState().request;
    if (!req) throw new Error("no request");
    useChatPost.getState().allow(req, 1000);
    expect(useChatPost.getState().take("story", 1000)).toBeNull();
    expect(useChatPost.getState().request).not.toBeNull();
    expect(useChatPost.getState().take("reel", 1000)).toEqual({ kind: "reel", caption: "HI" });
    expect(useChatPost.getState().request).toBeNull();
  });

  it("9c. an allowed request nobody took in time is forgotten, not run", () => {
    useChatPost.getState().drop();
    useChatPost.getState().ask({ kind: "story", words: "HI", song: null }, 1000);
    const req = useChatPost.getState().request;
    if (!req) throw new Error("no request");
    useChatPost.getState().allow(req, 2000);
    expect(useChatPost.getState().take("story", 2001 + CHAT_POST_TAKE_MS)).toBeNull();
    expect(useChatPost.getState().request).toBeNull();
    useChatPost.getState().ask({ kind: "story", words: "HI", song: null }, 1000);
    const req2 = useChatPost.getState().request;
    if (!req2) throw new Error("no request");
    useChatPost.getState().allow(req2, 2000);
    expect(useChatPost.getState().take("story", 2000 + CHAT_POST_TAKE_MS)).toEqual({ kind: "story", words: "HI", song: null });
  });

  it("9d. allow does nothing for a request the store no longer holds", () => {
    useChatPost.getState().drop();
    useChatPost.getState().ask({ kind: "story", words: "HI", song: null }, 1000);
    const old = useChatPost.getState().request;
    if (!old) throw new Error("no request");
    useChatPost.getState().ask({ kind: "reel", caption: "B" }, 1500);
    useChatPost.getState().allow(old, 2000);
    expect(useChatPost.getState().request?.allowedAt).toBeUndefined();
    expect(useChatPost.getState().request?.kind).toBe("reel");
  });

  it("10. ask then drop", () => {
    useChatPost.getState().drop();
    useChatPost.getState().ask({ kind: "story", words: "HI", song: null }, 1000);
    useChatPost.getState().drop();
    expect(useChatPost.getState().request).toBeNull();
    expect(useChatPost.getState().take("story", 1000)).toBeNull();
  });

  it("11. isFreshPost boundaries", () => {
    expect(isFreshPost(1000, 1000 + CHAT_POST_FRESH_MS)).toBe(true);
    expect(isFreshPost(1000, 1001 + CHAT_POST_FRESH_MS)).toBe(false);
    expect(isFreshPost(2000, 1000)).toBe(false);
  });
});
