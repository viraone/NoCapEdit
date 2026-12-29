import { describe, expect, it } from "vitest";
import { formatPostedDate, formatRefreshProgress, formatViews } from "@/lib/tiktok/format";

describe("tiktok videos formatting", () => {
  it("formats view counts concisely", () => {
    expect(formatViews(null)).toBe("Views unknown");
    expect(formatViews(1)).toBe("1 view");
    expect(formatViews(92)).toBe("92 views");
    expect(formatViews(1250)).toBe("1.3K views");
    expect(formatViews(1000)).toBe("1K views");
    expect(formatViews(1200000)).toBe("1.2M views");
  });

  it("formats posted dates and handles missing timestamps", () => {
    expect(formatPostedDate(0)).toBe("Unknown date");
    expect(formatPostedDate(1700000000)).toContain("2023");
  });

  it("formats refresh progress messages", () => {
    expect(formatRefreshProgress(null)).toBe("");
    expect(formatRefreshProgress({ stage: "listing" })).toBe("Checking TikTok…");
    expect(formatRefreshProgress({ stage: "other" })).toBe("Checking TikTok…");
    expect(formatRefreshProgress({ stage: "saving", current: 3, total: 16 })).toBe("Saving 3 of 16");
    expect(formatRefreshProgress({ stage: "saving", current: 0, total: 0 })).toBe("Checking TikTok…");
  });
});
