import { describe, expect, it } from "vitest";
import { TIKTOK_MAX_HASHTAGS, tiktokTags } from "@/lib/coach/tiktokTags";
import { TIKTOK_MAX_HASHTAGS as DESKTOP_MAX, parsePackageReply } from "../../desktop/lib/postPackage.mjs";

describe("tiktokTags", () => {
  it("keeps the first five hashtags and names the rest", () => {
    const r = tiktokTags("#a #b #c #d #e #f #g #h");
    expect(r.kept).toBe("#a #b #c #d #e");
    expect(r.left).toEqual(["#f", "#g", "#h"]);
  });

  it("leaves five or fewer as they are", () => {
    expect(tiktokTags("#a  #b\n#c")).toEqual({ kept: "#a #b #c", left: [] });
    expect(tiktokTags("")).toEqual({ kept: "", left: [] });
  });

  it("a word that is not a hashtag stays and does not count", () => {
    const r = tiktokTags("#a plain #b #c #d #e #f");
    expect(r.kept).toBe("#a plain #b #c #d #e");
    expect(r.left).toEqual(["#f"]);
  });

  it("the page and the app agree on the limit", () => {
    expect(TIKTOK_MAX_HASHTAGS).toBe(5);
    expect(DESKTOP_MAX).toBe(TIKTOK_MAX_HASHTAGS);
  });

  it("a TikTok caption is written with at most five hashtags", () => {
    const tags = Array.from({ length: 10 }, (_, i) => `#t${i}`);
    const reply = JSON.stringify({ caption: "C", hashtags: tags, firstComment: "", sendReason: "" });
    expect(parsePackageReply(reply, DESKTOP_MAX)!.hashtags).toEqual(["#t0", "#t1", "#t2", "#t3", "#t4"]);
    expect(parsePackageReply(reply)!.hashtags.length).toBe(8);
  });
});
