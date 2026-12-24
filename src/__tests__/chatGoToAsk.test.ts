import { describe, expect, it } from "vitest";
import { goToAsk, goToReply } from "@/lib/chat/goToAsk";

describe("goToAsk", () => {
  it("parses uppercase go to with padded time", () => {
    expect(goToAsk("GO TO 00:02", 52.2)).toEqual({ seconds: 2, play: false, past: false });
  });

  it("ignores trailing period", () => {
    expect(goToAsk("go to 0:02.", 52.2)).toEqual({ seconds: 2, play: false, past: false });
  });

  it("ignores extra spaces and parses decimal time", () => {
    expect(goToAsk("  Jump to 0:15.5 ", 52.2)).toEqual({ seconds: 15.5, play: false, past: false });
  });

  it("parses seconds with s suffix", () => {
    expect(goToAsk("skip to 12s", 52.2)).toEqual({ seconds: 12, play: false, past: false });
  });

  it("parses seconds with word", () => {
    expect(goToAsk("go to 12 seconds", 52.2)).toEqual({ seconds: 12, play: false, past: false });
  });

  it("strips polite words at both ends", () => {
    expect(goToAsk("can you go to 0:30 please?", 52.2)).toEqual({ seconds: 30, play: false, past: false });
  });

  it("parses play from", () => {
    expect(goToAsk("play from 0:30", 52.2)).toEqual({ seconds: 30, play: true, past: false });
  });

  it("parses play from the start", () => {
    expect(goToAsk("Play from the start", 52.2)).toEqual({ seconds: 0, play: true, past: false });
  });

  it("parses go to the end", () => {
    expect(goToAsk("go to the end", 52.2)).toEqual({ seconds: 52.2, play: false, past: false });
  });

  it("parses h:mm:ss", () => {
    expect(goToAsk("go to 1:02:03", 5000)).toEqual({ seconds: 3723, play: false, past: false });
  });

  it("clamps past the end", () => {
    expect(goToAsk("go to 5:00", 52.2)).toEqual({ seconds: 52.2, play: false, past: true });
  });

  it("ignores trailing place words", () => {
    expect(goToAsk("move the playhead to 0:05 in the video", 52.2)).toEqual({ seconds: 5, play: false, past: false });
  });

  it("rejects extra words after the time", () => {
    expect(goToAsk("go to 0:02 and cut the rest", 52.2)).toBeNull();
  });

  it("rejects cut command", () => {
    expect(goToAsk("cut 0:02 to 0:05", 52.2)).toBeNull();
  });

  it("rejects non-time place", () => {
    expect(goToAsk("go to the trim tool", 52.2)).toBeNull();
  });

  it("rejects captions", () => {
    expect(goToAsk("go to captions", 52.2)).toBeNull();
  });

  it("rejects invalid seconds", () => {
    expect(goToAsk("go to 0:75", 52.2)).toBeNull();
  });

  it("rejects bare play", () => {
    expect(goToAsk("play", 52.2)).toBeNull();
  });

  it("rejects missing place", () => {
    expect(goToAsk("go to", 52.2)).toBeNull();
  });

  it("rejects non-positive length", () => {
    expect(goToAsk("go to 0:02", 0)).toBeNull();
  });
});

describe("goToReply", () => {
  it("writes whole seconds as m:ss", () => {
    expect(goToReply({ seconds: 2, play: false, past: false })).toBe("Moved to 0:02.");
  });

  it("writes one decimal when not whole", () => {
    expect(goToReply({ seconds: 15.5, play: false, past: false })).toBe("Moved to 0:15.5.");
  });

  it("writes minutes unpadded", () => {
    expect(goToReply({ seconds: 75, play: false, past: false })).toBe("Moved to 1:15.");
  });

  it("writes decimal length", () => {
    expect(goToReply({ seconds: 52.2, play: false, past: false })).toBe("Moved to 0:52.2.");
  });

  it("rounds to one decimal before writing, so 59.96 is 1:00", () => {
    expect(goToReply({ seconds: 59.96, play: false, past: false })).toBe("Moved to 1:00.");
  });

  it("says past the end", () => {
    expect(goToReply({ seconds: 52.2, play: false, past: true })).toBe(
      "The video is only 0:52.2 long, so I went to the end."
    );
  });

  it("says playing", () => {
    expect(goToReply({ seconds: 30, play: true, past: false })).toBe("Playing from 0:30.");
  });

  it("says moved", () => {
    expect(goToReply({ seconds: 2, play: false, past: false })).toBe("Moved to 0:02.");
  });
});
