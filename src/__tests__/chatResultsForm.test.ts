import { describe, expect, it } from "vitest";
import {
  EMPTY_FORM,
  formToPost,
  postToForm,
  fillFromShot,
  type ResultsForm,
} from "@/lib/coach/resultsForm";
import type { PostResult } from "@/lib/coach/postResults";

function baseForm(overrides: Partial<ResultsForm> = {}): ResultsForm {
  return { ...EMPTY_FORM, ...overrides };
}

describe("EMPTY_FORM", () => {
  it("has all empty strings", () => {
    expect(EMPTY_FORM).toEqual({
      name: "",
      hook: "",
      postedAt: "",
      length: "",
      views: "",
      reach: "",
      avgWatch: "",
      skip: "",
      full: "",
      likes: "",
      comments: "",
      sends: "",
      saves: "",
      follows: "",
    });
  });
});

describe("formToPost", () => {
  it("errors when name is empty", () => {
    const res = formToPost(baseForm({ views: "100" }), "id1", null, "2026-01-01");
    expect(res).toEqual({ ok: false, error: "Give the post a name." });
  });

  it("errors when neither views nor reach present", () => {
    const res = formToPost(baseForm({ name: "Hi" }), "id1", null, "2026-01-01");
    expect(res).toEqual({ ok: false, error: "Enter views or viewers." });
  });

  it("parses length as seconds", () => {
    const res = formToPost(baseForm({ name: "Hi", views: "100", length: "1:05" }), "id1", null, "2026-01-01");
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.post.lengthSec).toBe(65);
  });

  it("parses avgWatch as seconds", () => {
    const res = formToPost(baseForm({ name: "Hi", views: "100", avgWatch: "30s" }), "id1", null, "2026-01-01");
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.post.avgWatchSec).toBe(30);
  });

  it("parses skip as percent", () => {
    const res = formToPost(baseForm({ name: "Hi", views: "100", skip: "45%" }), "id1", null, "2026-01-01");
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.post.skipPercent).toBe(45);
  });

  it("parses counts", () => {
    const res = formToPost(
      baseForm({ name: "Hi", views: "1.2K", likes: "87", comments: "5", sends: "3", saves: "2", follows: "1" }),
      "id1",
      null,
      "2026-01-01",
    );
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.post.views).toBe(1200);
      expect(res.post.likes).toBe(87);
      expect(res.post.comments).toBe(5);
      expect(res.post.sends).toBe(3);
      expect(res.post.saves).toBe(2);
      expect(res.post.follows).toBe(1);
    }
  });

  it("empty box after trim -> null", () => {
    const res = formToPost(baseForm({ name: "Hi", views: "100", length: "   " }), "id1", null, "2026-01-01");
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.post.lengthSec).toBeNull();
  });

  it("bad length -> error", () => {
    const res = formToPost(baseForm({ name: "Hi", views: "100", length: "abc" }), "id1", null, "2026-01-01");
    expect(res).toEqual({ ok: false, error: "Check the Length box." });
  });

  it("bad views -> error", () => {
    const res = formToPost(baseForm({ name: "Hi", views: "abc" }), "id1", null, "2026-01-01");
    expect(res).toEqual({ ok: false, error: "Check the Views box." });
  });

  it("bad reach -> error", () => {
    const res = formToPost(baseForm({ name: "Hi", reach: "abc" }), "id1", null, "2026-01-01");
    expect(res).toEqual({ ok: false, error: "Check the Viewers box." });
  });

  it("bad avgWatch -> error", () => {
    const res = formToPost(baseForm({ name: "Hi", views: "100", avgWatch: "abc" }), "id1", null, "2026-01-01");
    expect(res).toEqual({ ok: false, error: "Check the Average watch time box." });
  });

  it("bad skip -> error", () => {
    const res = formToPost(baseForm({ name: "Hi", views: "100", skip: "abc" }), "id1", null, "2026-01-01");
    expect(res).toEqual({ ok: false, error: "Check the Skip rate box." });
  });

  it("bad likes -> error", () => {
    const res = formToPost(baseForm({ name: "Hi", views: "100", likes: "abc" }), "id1", null, "2026-01-01");
    expect(res).toEqual({ ok: false, error: "Check the Likes box." });
  });

  it("bad comments -> error", () => {
    const res = formToPost(baseForm({ name: "Hi", views: "100", comments: "abc" }), "id1", null, "2026-01-01");
    expect(res).toEqual({ ok: false, error: "Check the Comments box." });
  });

  it("bad sends -> error", () => {
    const res = formToPost(baseForm({ name: "Hi", views: "100", sends: "abc" }), "id1", null, "2026-01-01");
    expect(res).toEqual({ ok: false, error: "Check the Sends box." });
  });

  it("bad saves -> error", () => {
    const res = formToPost(baseForm({ name: "Hi", views: "100", saves: "abc" }), "id1", null, "2026-01-01");
    expect(res).toEqual({ ok: false, error: "Check the Saves box." });
  });

  it("bad follows -> error", () => {
    const res = formToPost(baseForm({ name: "Hi", views: "100", follows: "abc" }), "id1", null, "2026-01-01");
    expect(res).toEqual({ ok: false, error: "Check the Follows box." });
  });

  it("first bad one in order", () => {
    const res = formToPost(
      baseForm({ name: "Hi", views: "100", length: "abc", likes: "xyz" }),
      "id1",
      null,
      "2026-01-01",
    );
    expect(res).toEqual({ ok: false, error: "Check the Length box." });
  });

  it("trims name and hook", () => {
    const res = formToPost(baseForm({ name: "  Hi  ", hook: "  H  ", views: "100" }), "id1", null, "2026-01-01");
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.post.name).toBe("Hi");
      expect(res.post.hook).toBe("H");
    }
  });

  it("name max 80", () => {
    const long = "a".repeat(100);
    const res = formToPost(baseForm({ name: long, views: "100" }), "id1", null, "2026-01-01");
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.post.name.length).toBe(80);
  });

  it("hook max 120", () => {
    const long = "b".repeat(150);
    const res = formToPost(baseForm({ name: "Hi", hook: long, views: "100" }), "id1", null, "2026-01-01");
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.post.hook.length).toBe(120);
  });

  it("postedAt kept when valid", () => {
    const res = formToPost(baseForm({ name: "Hi", views: "100", postedAt: "2026-12-03T19:30" }), "id1", null, "2026-01-01");
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.post.postedAt).toBe("2026-12-03T19:30");
  });

  it("postedAt cleared when invalid", () => {
    const res = formToPost(baseForm({ name: "Hi", views: "100", postedAt: "2026-12-03" }), "id1", null, "2026-01-01");
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.post.postedAt).toBe("");
  });

  it("savedAt = today", () => {
    const res = formToPost(baseForm({ name: "Hi", views: "100" }), "id1", null, "2026-01-01");
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.post.savedAt).toBe("2026-01-01");
  });

  it("id and projectId passed through", () => {
    const res = formToPost(baseForm({ name: "Hi", views: "100" }), "id1", "proj1", "2026-01-01");
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.post.id).toBe("id1");
      expect(res.post.projectId).toBe("proj1");
    }
  });

  it("full 22 gives fullPercent 22", () => {
    const res = formToPost(baseForm({ name: "Hi", views: "100", full: "22" }), "id1", null, "2026-01-01");
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.post.fullPercent).toBe(22);
  });

  it("full empty gives no fullPercent key", () => {
    const res = formToPost(baseForm({ name: "Hi", views: "100", full: "" }), "id1", null, "2026-01-01");
    expect(res.ok).toBe(true);
    if (res.ok) expect("fullPercent" in res.post).toBe(false);
  });

  it("platform tiktok gives platform tiktok", () => {
    const res = formToPost(baseForm({ name: "Hi", views: "100" }), "id1", null, "2026-01-01", "tiktok");
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.post.platform).toBe("tiktok");
  });

  it("no platform arg gives no platform key", () => {
    const res = formToPost(baseForm({ name: "Hi", views: "100" }), "id1", null, "2026-01-01");
    expect(res.ok).toBe(true);
    if (res.ok) expect("platform" in res.post).toBe(false);
  });

  it("bad full -> error", () => {
    const res = formToPost(baseForm({ name: "Hi", views: "100", full: "abc" }), "id1", null, "2026-01-01");
    expect(res).toEqual({ ok: false, error: "Check the Watched full video box." });
  });
});

describe("postToForm", () => {
  it("numbers as plain strings, null as empty", () => {
    const post: PostResult = {
      id: "id1",
      projectId: null,
      name: "Hi",
      hook: "H",
      postedAt: "2026-12-03T19:30",
      lengthSec: 65,
      views: 1200,
      reach: null,
      avgWatchSec: 30,
      skipPercent: 45,
      likes: 87,
      comments: null,
      sends: 3,
      saves: null,
      follows: 1,
      savedAt: "2026-01-01",
    };
    const form = postToForm(post);
    expect(form).toEqual({
      name: "Hi",
      hook: "H",
      postedAt: "2026-12-03T19:30",
      length: "65",
      views: "1200",
      reach: "",
      avgWatch: "30",
      skip: "45",
      full: "",
      likes: "87",
      comments: "",
      sends: "3",
      saves: "",
      follows: "1",
    });
  });

  it("fullPercent 22 gives full 22", () => {
    const post: PostResult = {
      id: "id1",
      projectId: null,
      name: "Hi",
      hook: "H",
      postedAt: "",
      lengthSec: null,
      views: 100,
      reach: null,
      avgWatchSec: null,
      skipPercent: null,
      likes: null,
      comments: null,
      sends: null,
      saves: null,
      follows: null,
      savedAt: "2026-01-01",
      fullPercent: 22,
    };
    const form = postToForm(post);
    expect(form.full).toBe("22");
  });

  it("no fullPercent gives full empty", () => {
    const post: PostResult = {
      id: "id1",
      projectId: null,
      name: "Hi",
      hook: "H",
      postedAt: "",
      lengthSec: null,
      views: 100,
      reach: null,
      avgWatchSec: null,
      skipPercent: null,
      likes: null,
      comments: null,
      sends: null,
      saves: null,
      follows: null,
      savedAt: "2026-01-01",
    };
    const form = postToForm(post);
    expect(form.full).toBe("");
  });
});

describe("fillFromShot", () => {
  it("returns a new object", () => {
    const form = baseForm({ name: "Hi", views: "100" });
    const shot = {
      views: "200",
      reach: "",
      avgWatch: "",
      skip: "",
      likes: "",
      comments: "",
      sends: "",
      saves: "",
      follows: "",
    };
    const out = fillFromShot(form, shot);
    expect(out).not.toBe(form);
    expect(out.views).toBe("200");
  });

  it("non-empty shot value replaces box", () => {
    const form = baseForm({ name: "Hi", views: "100", likes: "5" });
    const shot = {
      views: "200",
      reach: "50",
      avgWatch: "30",
      skip: "10",
      likes: "9",
      comments: "2",
      sends: "1",
      saves: "3",
      follows: "4",
    };
    const out = fillFromShot(form, shot);
    expect(out.views).toBe("200");
    expect(out.reach).toBe("50");
    expect(out.avgWatch).toBe("30");
    expect(out.skip).toBe("10");
    expect(out.likes).toBe("9");
    expect(out.comments).toBe("2");
    expect(out.sends).toBe("1");
    expect(out.saves).toBe("3");
    expect(out.follows).toBe("4");
  });

  it("empty shot value leaves box", () => {
    const form = baseForm({ name: "Hi", views: "100", likes: "5" });
    const shot = {
      views: "",
      reach: "",
      avgWatch: "",
      skip: "",
      likes: "",
      comments: "",
      sends: "",
      saves: "",
      follows: "",
    };
    const out = fillFromShot(form, shot);
    expect(out.views).toBe("100");
    expect(out.likes).toBe("5");
  });

  it("name, hook, postedAt, length untouched", () => {
    const form = baseForm({ name: "Hi", hook: "H", postedAt: "2026-12-03T19:30", length: "60", views: "100" });
    const shot = {
      views: "200",
      reach: "",
      avgWatch: "",
      skip: "",
      likes: "",
      comments: "",
      sends: "",
      saves: "",
      follows: "",
    };
    const out = fillFromShot(form, shot);
    expect(out.name).toBe("Hi");
    expect(out.hook).toBe("H");
    expect(out.postedAt).toBe("2026-12-03T19:30");
    expect(out.length).toBe("60");
  });
});
