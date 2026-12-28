import { describe, expect, it } from "vitest";
import {
  shouldCheckMissed,
  missedAskFor,
  withMissed,
  withoutStaleChecks,
  withoutPlannedMusic,
  CHECKING,
  FAILED,
} from "@/lib/chat/missedCheck";
import type { MissedItem } from "@/lib/chat/chatBridge";

describe("shouldCheckMissed", () => {
  const longAsk = "x".repeat(400);
  const shortAsk = "short ask";

  it("returns false for a short ask with 3 steps", () => {
    const proposal = {
      steps: [{ summary: "a" }, { summary: "b" }, { summary: "c" }],
      refused: [],
    };
    expect(shouldCheckMissed(shortAsk, proposal)).toBe(false);
  });

  it("returns false for a long ask with 1 step", () => {
    const proposal = { steps: [{ summary: "a" }], refused: [] };
    expect(shouldCheckMissed(longAsk, proposal)).toBe(false);
  });

  it("returns true for a long ask with 2 steps", () => {
    const proposal = { steps: [{ summary: "a" }, { summary: "b" }], refused: [] };
    expect(shouldCheckMissed(longAsk, proposal)).toBe(true);
  });

  it("returns false when proposal is undefined", () => {
    expect(shouldCheckMissed(longAsk, undefined)).toBe(false);
  });
});

describe("missedAskFor", () => {
  it("trims and cuts message to 8000 characters", () => {
    const askText = "  " + "y".repeat(9000) + "  ";
    const result = missedAskFor(askText, { steps: [], refused: [] });
    expect(result.message).toBe("y".repeat(8000));
  });

  it("cuts steps to 400 chars, drops empty, caps at 40", () => {
    const steps = Array.from({ length: 50 }, (_, i) => ({
      summary: i % 5 === 0 ? "" : "s".repeat(500),
    }));
    const result = missedAskFor("ask", { steps, refused: [] });
    expect(result.steps.length).toBe(40);
    expect(result.steps.every((s) => s.length === 400)).toBe(true);
  });

  it("omits refused key when empty", () => {
    const result = missedAskFor("ask", { steps: [], refused: [] });
    expect("refused" in result).toBe(false);
  });

  it("cuts refused to 400 chars and caps at 20", () => {
    const refused = Array.from({ length: 30 }, () => "r".repeat(500));
    const result = missedAskFor("ask", { steps: [], refused });
    expect(result.refused?.length).toBe(20);
    expect(result.refused?.every((r) => r.length === 400)).toBe(true);
  });
});

describe("withMissed", () => {
  it("returns same array when id not found", () => {
    const thread = [{ id: 1 }, { id: 2 }];
    const result = withMissed(thread, 99, CHECKING);
    expect(result).toBe(thread);
  });

  it("copies only the matching message", () => {
    const thread = [{ id: 1 }, { id: 2 }];
    const result = withMissed(thread, 2, FAILED);
    expect(result).not.toBe(thread);
    expect(result[0]).toBe(thread[0]);
    expect(result[1]).not.toBe(thread[1]);
    expect((result[1] as { missed?: typeof FAILED }).missed).toBe(FAILED);
  });
});

describe("withoutStaleChecks", () => {
  it("returns same array when nothing is stale", () => {
    const thread = [{ id: 1, missed: FAILED }, { id: 2 }];
    const result = withoutStaleChecks(thread);
    expect(result).toBe(thread);
  });

  it("removes missed from checking messages", () => {
    const thread = [
      { id: 1, missed: CHECKING },
      { id: 2, missed: FAILED },
    ];
    const result = withoutStaleChecks(thread);
    expect(result).not.toBe(thread);
    expect(result[0]).not.toBe(thread[0]);
    expect("missed" in result[0]).toBe(false);
    expect(result[1]).toBe(thread[1]);
  });
});

describe("withoutPlannedMusic", () => {
  const musicSteps = [{ summary: "Add music from a file you choose" }];
  const noMusicSteps = [{ summary: "Mute the video's own sound (every clip)" }];

  const item = (asked: string): MissedItem => ({
    asked,
    why: "r",
  });

  it("drops items that ask only for music when plan has Add music step", () => {
    const items = [
      item("add music"),
      item("And add background music to the video"),
      item("add a song"),
    ];
    const result = withoutPlannedMusic(items, musicSteps);
    expect(result).toEqual([]);
  });

  it("keeps items that mention music but ask for more", () => {
    const items = [
      item("fade the music out at the end"),
      item("add music from TikTok's library"),
      item("caption shadow"),
    ];
    const result = withoutPlannedMusic(items, musicSteps);
    expect(result).toEqual(items);
  });

  it("keeps all items when plan has no Add music step", () => {
    const items = [item("add music")];
    expect(withoutPlannedMusic(items, noMusicSteps)).toEqual(items);
  });

  it("keeps all items when steps are undefined", () => {
    const items = [item("add music")];
    expect(withoutPlannedMusic(items, undefined)).toEqual(items);
  });
});

describe("constants", () => {
  it("CHECKING has checking state and empty items", () => {
    expect(CHECKING.state).toBe("checking");
    expect(CHECKING.items).toEqual([]);
  });

  it("FAILED has failed state and empty items", () => {
    expect(FAILED.state).toBe("failed");
    expect(FAILED.items).toEqual([]);
  });
});
