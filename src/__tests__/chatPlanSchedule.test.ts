// @vitest-environment node
import { describe, expect, it } from "vitest";
import { planSchedule } from "@/lib/chat/planSchedule";
import { DEFAULT_LINK_URL, DEFAULT_MENTIONS, mentionList } from "@/lib/schedule/scheduleForm";

const now = new Date(2026, 11, 3, 9, 0).getTime();

describe("planSchedule", () => {
  it("case 1: empty raw and typed", () => {
    const r = planSchedule({}, "", now);
    expect(r.wanted.at).toBe(0);
    expect(r.wanted.audience).toBe("story");
    expect(r.wanted.highlight).toBe("");
    expect(r.wanted.options.mute).toBe(false);
    expect(r.wanted.options.music).toBeNull();
    expect(r.wanted.options.linkUrl).toBe(DEFAULT_LINK_URL);
    expect(r.wanted.options.mentions).toEqual(mentionList(DEFAULT_MENTIONS));
    expect(r.refused).toEqual([]);
    expect(planSchedule(null, "", now).refused).toEqual([]);
    expect(planSchedule("x", "", now).refused).toEqual([]);
  });

  it("case 2: time handling", () => {
    expect(planSchedule({ at: "2026-12-04 10:00" }, "", now).wanted.at).toBe(new Date(2026, 11, 4, 10, 0).getTime());
    for (const at of ["2026-12-02 10:00", "2026-12-03 09:02", "soon"]) {
      const r = planSchedule({ at }, "", now);
      expect(r.wanted.at).toBe(0);
      expect(r.refused.some((s) => s.startsWith("Time:"))).toBe(true);
    }
  });

  it("case 3: words and sticker", () => {
    const r = planSchedule({ words: "SEE YOU FRIDAY", sticker: "SIGN UP" }, "", now);
    expect(r.wanted.options.overlay).toBe("SEE YOU FRIDAY");
    expect(r.wanted.options.linkLabel).toBe("SIGN UP");
    const emoji = planSchedule({ words: "hi 😀" }, "", now);
    expect(emoji.wanted.options.overlay).toBe("");
    expect(emoji.refused.some((s) => s.startsWith("Words"))).toBe(true);
    const long = planSchedule({ words: "a".repeat(81) }, "", now);
    expect(long.wanted.options.overlay).toBe("");
    expect(long.refused.some((s) => s.startsWith("Words"))).toBe(true);
  });

  it("case 4: link", () => {
    const link = "https://example.com/show";
    expect(planSchedule({ link }, `go ${link}`, now).wanted.options.linkUrl).toBe(link);
    expect(planSchedule({ link }, "example.com/show.", now).wanted.options.linkUrl).toBe(link);
    const notTyped = planSchedule({ link }, "", now);
    expect(notTyped.wanted.options.linkUrl).toBe(DEFAULT_LINK_URL);
    expect(notTyped.refused.some((s) => s.startsWith("Link:"))).toBe(true);
    const http = planSchedule({ link: "http://example.com/show" }, "http://example.com/show", now);
    expect(http.wanted.options.linkUrl).toBe(DEFAULT_LINK_URL);
    expect(http.refused.some((s) => s.startsWith("Link:"))).toBe(true);
  });

  it("case 5: mentions", () => {
    const m = ["@newcomic", "@dinodadcomedy"];
    const r1 = planSchedule({ mentions: m }, "", now);
    expect(r1.wanted.options.mentions).toEqual(["dinodadcomedy"]);
    expect(r1.refused.some((s) => s.startsWith("Mention: @newcomic"))).toBe(true);
    const r2 = planSchedule({ mentions: m }, "please add @newcomic", now);
    expect(r2.wanted.options.mentions).toEqual(["newcomic", "dinodadcomedy"]);
    expect(planSchedule({ mentions: [] }, "", now).wanted.options.mentions).toEqual([]);
    const r3 = planSchedule({ mentions: ["@evil.com"] }, "mail me at a@evil.com", now);
    expect(r3.wanted.options.mentions).toEqual([]);
  });

  it("case 6: music", () => {
    const both = planSchedule({ song: "S", artist: "A" }, "", now);
    expect(both.wanted.options.music).toEqual({ title: "S", artist: "A" });
    expect(both.wanted.options.mute).toBe(true);
    const only = planSchedule({ song: "S" }, "", now);
    expect(only.wanted.options.music).toBeNull();
    expect(only.refused.some((s) => s.startsWith("Music:"))).toBe(true);
  });

  it("case 7: highlight", () => {
    expect(planSchedule({ highlight: "Shows" }, "see my SHOWS", now).wanted.highlight).toBe("Shows");
    const r = planSchedule({ highlight: "Shows" }, "", now);
    expect(r.wanted.highlight).toBe("");
    expect(r.refused.some((s) => s.startsWith("Highlight:"))).toBe(true);
  });

  it("case 8: close friends", () => {
    expect(planSchedule({ closeFriends: true }, "only my Close Friends", now).wanted.audience).toBe("close");
    expect(planSchedule({ closeFriends: true }, "schedule it", now).wanted.audience).toBe("story");
  });
});
