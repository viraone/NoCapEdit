import { describe, expect, it } from "vitest";
import {
  askedLength,
  lengthLine,
  type AskedLength,
} from "@/lib/chat/askedLength";

describe("askedLength", () => {
  it("parses Form A with range and video keyword", () => {
    const result = askedLength(
      "Edit video_1.mp4 into a 35–40 second vertical TikTok video (9:16, 1080x1920)"
    );
    expect(result).toEqual({ min: 35, max: 40 });
  });

  it("parses Form A with range and TikTok keyword", () => {
    const result = askedLength(
      "export a 40–45 second 9:16 vertical TikTok video (1080x1920)"
    );
    expect(result).toEqual({ min: 40, max: 45 });
  });

  it("parses Form B down to about range", () => {
    const result = askedLength("cut it down to about 30-40 seconds");
    expect(result).toEqual({ min: 30, max: 40 });
  });

  it("parses Form B make it single number", () => {
    const result = askedLength("make it 40 seconds");
    expect(result).toEqual({ min: 40, max: 40 });
  });

  it("parses Form B keep the video under", () => {
    const result = askedLength("keep the video under 60 seconds");
    expect(result).toEqual({ min: 0, max: 60 });
  });

  it("returns null for cut about range instead of", () => {
    const result = askedLength("Cut about 30–50 seconds instead of 30–49.");
    expect(result).toBeNull();
  });

  it("returns null for cut to range", () => {
    const result = askedLength("Cut 30 to 50 seconds.");
    expect(result).toBeNull();
  });

  it("returns null for first prefix", () => {
    const result = askedLength(
      "put a still over the first 3 seconds of the video"
    );
    expect(result).toBeNull();
  });

  it("returns null for trim to small number", () => {
    const result = askedLength("trim the logo card to 2 seconds");
    expect(result).toBeNull();
  });

  it("returns null for hyphenated small number", () => {
    const result = askedLength("a 2-second Purrified Air end logo");
    expect(result).toBeNull();
  });

  it("returns null for first prefix with video", () => {
    const result = askedLength(
      "Top bar (first 4 seconds): Add bold white text to the video"
    );
    expect(result).toBeNull();
  });
});

describe("lengthLine", () => {
  it("formats about with range and too long", () => {
    const asked: AskedLength = { min: 35, max: 40 };
    const result = lengthLine(91.2, asked, "about");
    expect(result.off).toBe(true);
    expect(result.text).toBe(
      "After these steps: about 1:31. You asked for 35–40 s. That is 51 s too long."
    );
  });

  it("formats atMost with single number", () => {
    const asked: AskedLength = { min: 40, max: 40 };
    const result = lengthLine(40, asked, "atMost");
    expect(result.off).toBe(false);
    expect(result.text).toBe(
      "After these steps: at most about 0:40. You asked for 40 s."
    );
  });

  it("formats now with at most asked and too short", () => {
    const asked: AskedLength = { min: 0, max: 60 };
    const result = lengthLine(50, asked, "now");
    expect(result.off).toBe(false);
    expect(result.text).toBe(
      "The video is now 0:50. You asked for at most 60 s."
    );
  });

  it("formats too short for min=max", () => {
    const asked: AskedLength = { min: 40, max: 40 };
    const result = lengthLine(30, asked, "now");
    expect(result.off).toBe(true);
    expect(result.text).toBe(
      "The video is now 0:30. You asked for 40 s. That is 10 s short."
    );
  });
});

it("reads two numbers joined by the word to", () => {
  expect(askedLength("export a 35 to 40 second video")).toEqual({ min: 35, max: 40 });
  expect(askedLength("cut it down to 30 to 40 seconds")).toEqual({ min: 30, max: 40 });
  expect(askedLength("Cut 30 to 50 seconds.")).toBeNull();
});

it("finds the length when the sentence ends after the word video", () => {
  expect(askedLength("It should end up as a 35 to 40 second TikTok video.")).toEqual({ min: 35, max: 40 });
  expect(askedLength("Hold it 30 seconds. Then post the video")).toBeNull();
});
