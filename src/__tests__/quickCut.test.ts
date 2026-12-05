import { describe, expect, it } from "vitest";
import { planCut, cutBitrate, cutLooksRight } from "@/lib/edit/quickCut";

describe("planCut", () => {
  const base = {
    container: "mp4" as const,
    videoCodec: "avc",
    audioCodec: "aac",
    hasAudio: true,
    rotation: 0,
    hdr: false,
  };

  it("returns copy for plain mp4 with avc video, aac audio, rotation 0, hdr false", () => {
    expect(planCut(base)).toBe("copy");
  });

  it("returns copy for mov with same properties", () => {
    expect(planCut({ ...base, container: "mov" })).toBe("copy");
  });

  it("returns copy for avc with no audio", () => {
    expect(planCut({ ...base, hasAudio: false, audioCodec: null })).toBe("copy");
  });

  it("returns hardware for hevc video", () => {
    expect(planCut({ ...base, videoCodec: "hevc" })).toBe("hardware");
  });

  it("returns hardware for avc with rotation 90", () => {
    expect(planCut({ ...base, rotation: 90 })).toBe("hardware");
  });

  it("returns ffmpeg for avc with audio opus", () => {
    expect(planCut({ ...base, audioCodec: "opus" })).toBe("ffmpeg");
  });

  it("returns hardware for hevc with aac audio", () => {
    expect(planCut({ ...base, videoCodec: "hevc", audioCodec: "aac" })).toBe("hardware");
  });

  it("returns ffmpeg for hevc with opus audio", () => {
    expect(planCut({ ...base, videoCodec: "hevc", audioCodec: "opus" })).toBe("ffmpeg");
  });

  it("returns ffmpeg for container other", () => {
    expect(planCut({ ...base, container: "other" })).toBe("ffmpeg");
  });

  it("returns ffmpeg for videoCodec null", () => {
    expect(planCut({ ...base, videoCodec: null })).toBe("ffmpeg");
  });

  it("returns ffmpeg for hdr true", () => {
    expect(planCut({ ...base, hdr: true })).toBe("ffmpeg");
  });

  it("returns ffmpeg for hasAudio true with audioCodec null", () => {
    expect(planCut({ ...base, hasAudio: true, audioCodec: null })).toBe("ffmpeg");
  });
});

describe("cutBitrate", () => {
  it("returns 8_000_000 for 1280x720", () => {
    expect(cutBitrate(1280, 720)).toBe(8_000_000);
  });

  it("returns 8_000_000 for 720x1280", () => {
    expect(cutBitrate(720, 1280)).toBe(8_000_000);
  });

  it("returns 14_000_000 for 1920x1080", () => {
    expect(cutBitrate(1920, 1080)).toBe(14_000_000);
  });

  it("returns 14_000_000 for 1080x1920", () => {
    expect(cutBitrate(1080, 1920)).toBe(14_000_000);
  });

  it("returns 35_000_000 for 3840x2160", () => {
    expect(cutBitrate(3840, 2160)).toBe(35_000_000);
  });
});

describe("cutLooksRight", () => {
  const want = { seconds: 57, width: 1920, height: 1080, hasAudio: true };

  it("returns true for duration 57.013", () => {
    expect(cutLooksRight({ duration: 57.013, width: 1920, height: 1080, hasAudio: true }, want)).toBe(true);
  });

  it("returns true for duration 56.76", () => {
    expect(cutLooksRight({ duration: 56.76, width: 1920, height: 1080, hasAudio: true }, want)).toBe(true);
  });

  it("returns false for duration 57.3", () => {
    expect(cutLooksRight({ duration: 57.3, width: 1920, height: 1080, hasAudio: true }, want)).toBe(false);
  });

  it("returns false for duration 55", () => {
    expect(cutLooksRight({ duration: 55, width: 1920, height: 1080, hasAudio: true }, want)).toBe(false);
  });

  it("returns false for width 1080 height 1920", () => {
    expect(cutLooksRight({ duration: 57, width: 1080, height: 1920, hasAudio: true }, want)).toBe(false);
  });

  it("returns false for hasAudio false", () => {
    expect(cutLooksRight({ duration: 57, width: 1920, height: 1080, hasAudio: false }, want)).toBe(false);
  });
});
