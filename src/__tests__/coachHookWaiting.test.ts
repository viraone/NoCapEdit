import { describe, expect, it } from "vitest";
import {
  hookPhase,
  pendingChecks,
  waitClock,
  midSentence,
  unfinishedSummary,
} from "@/lib/coach/hookWaiting";
import type { HookMeasures } from "@/lib/coach/hookMeasures";

function baseMeasures(over: Partial<HookMeasures> = {}): HookMeasures {
  return {
    stillSeconds: 0,
    cutsInFirst3: 0,
    hasCaptions: true,
    firstWordAt: 1,
    firstTextAt: 0.2,
    openingText: "",
    laughsChecked: false,
    firstLaughAt: null,
    facesChecked: false,
    firstFaceAt: null,
    firstSmallFaceAt: null,
    openingLoudness: null,
    openingSpeech: "",
    firstOverlayAt: null,
    firstLoudAt: null,
    ...over,
  };
}

describe("hookPhase", () => {
  it("measuring is checking regardless of other flags", () => {
    expect(hookPhase({ status: "measuring", hasVerdict: false, hasAi: false, canAsk: false })).toBe("checking");
    expect(hookPhase({ status: "measuring", hasVerdict: true, hasAi: true, canAsk: true })).toBe("checking");
  });

  it("asking is checking regardless of other flags", () => {
    expect(hookPhase({ status: "asking", hasVerdict: false, hasAi: false, canAsk: false })).toBe("checking");
    expect(hookPhase({ status: "asking", hasVerdict: true, hasAi: true, canAsk: true })).toBe("checking");
  });

  it("done with verdict, canAsk and no ai is unfinished", () => {
    expect(hookPhase({ status: "done", hasVerdict: true, hasAi: false, canAsk: true })).toBe("unfinished");
  });

  it("error with verdict, canAsk and no ai is unfinished", () => {
    expect(hookPhase({ status: "error", hasVerdict: true, hasAi: false, canAsk: true })).toBe("unfinished");
  });

  it("done with verdict and ai is final", () => {
    expect(hookPhase({ status: "done", hasVerdict: true, hasAi: true, canAsk: true })).toBe("final");
  });

  it("done with verdict but cannot ask is final", () => {
    expect(hookPhase({ status: "done", hasVerdict: true, hasAi: false, canAsk: false })).toBe("final");
  });

  it("error with verdict and ai is final", () => {
    expect(hookPhase({ status: "error", hasVerdict: true, hasAi: true, canAsk: true })).toBe("final");
  });

  it("done without verdict is none", () => {
    expect(hookPhase({ status: "done", hasVerdict: false, hasAi: false, canAsk: true })).toBe("none");
  });

  it("idle is none", () => {
    expect(hookPhase({ status: "idle", hasVerdict: true, hasAi: true, canAsk: true })).toBe("none");
  });

  it("unknown status is none", () => {
    expect(hookPhase({ status: "weird", hasVerdict: true, hasAi: true, canAsk: true })).toBe("none");
  });
});

describe("pendingChecks", () => {
  it("tiktok with missing facts lists both checks", () => {
    expect(pendingChecks(baseMeasures({ tiktok: true }))).toEqual([
      "Opening picture",
      "Picture fits the screen",
    ]);
  });

  it("tiktok with null cardTimes and null cutTimes lists both", () => {
    const m = baseMeasures({
      tiktok: true,
      tiktokFacts: {
        duration: 10,
        musicTrack: false,
        textLines: [],
        stillTimes: [],
        blackTimes: [],
        cardTimes: null,
        cutTimes: null,
        coveredTimes: null,
        outsideBox: null,
      },
    });
    expect(pendingChecks(m)).toEqual(["Opening picture", "Picture fits the screen"]);
  });

  it("tiktok with empty cardTimes counts as done", () => {
    const m = baseMeasures({
      tiktok: true,
      tiktokFacts: {
        duration: 10,
        musicTrack: false,
        textLines: [],
        stillTimes: [],
        blackTimes: [],
        cardTimes: [],
        cutTimes: null,
        coveredTimes: null,
        outsideBox: null,
      },
    });
    expect(pendingChecks(m)).toEqual(["Picture fits the screen"]);
  });

  it("tiktok with both arrays present lists nothing", () => {
    const m = baseMeasures({
      tiktok: true,
      tiktokFacts: {
        duration: 10,
        musicTrack: false,
        textLines: [],
        stillTimes: [],
        blackTimes: [],
        cardTimes: [],
        cutTimes: [],
        coveredTimes: null,
        outsideBox: null,
      },
    });
    expect(pendingChecks(m)).toEqual([]);
  });

  it("tiktok ignores facesChecked", () => {
    const m = baseMeasures({
      tiktok: true,
      facesChecked: false,
      tiktokFacts: {
        duration: 10,
        musicTrack: false,
        textLines: [],
        stillTimes: [],
        blackTimes: [],
        cardTimes: [],
        cutTimes: [],
        coveredTimes: null,
        outsideBox: null,
      },
    });
    expect(pendingChecks(m)).toEqual([]);
  });

  it("non-tiktok with facesChecked false lists a close face", () => {
    expect(pendingChecks(baseMeasures({ facesChecked: false }))).toEqual(["A close face"]);
  });

  it("non-tiktok with facesChecked true lists nothing", () => {
    expect(pendingChecks(baseMeasures({ facesChecked: true }))).toEqual([]);
  });
});

describe("waitClock", () => {
  it("zero is 0:00", () => {
    expect(waitClock(0)).toBe("0:00");
  });

  it("rounds down seconds", () => {
    expect(waitClock(14999)).toBe("0:14");
  });

  it("formats minutes and two-digit seconds", () => {
    expect(waitClock(75000)).toBe("1:15");
  });

  it("negative is 0:00", () => {
    expect(waitClock(-1000)).toBe("0:00");
  });

  it("NaN is 0:00", () => {
    expect(waitClock(NaN)).toBe("0:00");
  });

  it("pads single-digit seconds", () => {
    expect(waitClock(5000)).toBe("0:05");
  });
});

describe("midSentence", () => {
  it("lower-cases a leading The", () => {
    expect(midSentence("The Mac Studio")).toBe("the Mac Studio");
  });

  it("keeps the rest of the name intact", () => {
    expect(midSentence("The AI")).toBe("the AI");
  });

  it("leaves names without a leading The alone", () => {
    expect(midSentence("OpenAI")).toBe("OpenAI");
  });

  it("does not change The without a space", () => {
    expect(midSentence("Theater")).toBe("Theater");
  });
});

describe("unfinishedSummary", () => {
  it("no missing checks", () => {
    expect(unfinishedSummary(2, 2, 0)).toBe("2 of 2 pass");
  });

  it("one missing check", () => {
    expect(unfinishedSummary(2, 2, 1)).toBe("2 of 2 pass, but one check was not done");
  });

  it("two missing checks", () => {
    expect(unfinishedSummary(2, 2, 2)).toBe("2 of 2 pass, but 2 checks were not done");
  });

  it("three missing checks uses the real number", () => {
    expect(unfinishedSummary(3, 5, 3)).toBe("3 of 5 pass, but 3 checks were not done");
  });
});
