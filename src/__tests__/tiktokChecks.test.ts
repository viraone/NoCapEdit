import { describe, expect, it } from "vitest";
import { openingPicture, riskyWords, tiktokCheckDetails } from "@/lib/coach/tiktokChecks";
import type { TikTokFacts } from "@/lib/coach/tiktokChecks";
import type { HookMeasures } from "@/lib/coach/hookMeasures";
import { BUILT_IN_VALUES } from "@/lib/coach/playbook";

function facts(over: Partial<TikTokFacts> = {}): TikTokFacts {
  return {
    duration: 12,
    musicTrack: false,
    textLines: [],
    stillTimes: [],
    blackTimes: [],
    cardTimes: [],
    outsideBox: null,
    ...over,
  };
}

function measures(over: Partial<HookMeasures> = {}): HookMeasures {
  return {
    stillSeconds: 0,
    cutsInFirst3: 0,
    hasCaptions: false,
    firstWordAt: null,
    firstTextAt: null,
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

describe("openingPicture", () => {
  it("unchecked when no stills", () => {
    expect(openingPicture(facts({ stillTimes: [] }))).toEqual({ state: "unchecked", realAt: null });
  });
  it("bad when first still is black, realAt is first real frame", () => {
    const f = facts({ stillTimes: [0, 0.5, 1, 2, 3, 4, 5], blackTimes: [0], cardTimes: [0.5, 1, 2, 3] });
    expect(openingPicture(f)).toEqual({ state: "bad", realAt: 4 });
  });
  it("bad when first still is a card", () => {
    const f = facts({ stillTimes: [0, 1], blackTimes: [], cardTimes: [0] });
    expect(openingPicture(f)).toEqual({ state: "bad", realAt: 1 });
  });
  it("unchecked when first still is not black but cards not looked", () => {
    const f = facts({ stillTimes: [0, 1], blackTimes: [], cardTimes: null });
    expect(openingPicture(f)).toEqual({ state: "unchecked", realAt: null });
  });
  it("good when first still is real", () => {
    const f = facts({ stillTimes: [0, 1], blackTimes: [], cardTimes: [] });
    expect(openingPicture(f)).toEqual({ state: "good", realAt: 0 });
  });
});

describe("riskyWords", () => {
  it("matches 100%", () => {
    expect(riskyWords(["100% pure"])).toEqual(["100%"]);
  });
  it("keeps regex order best before 100%", () => {
    expect(riskyWords(["the best 100%"])).toEqual(["best", "100%"]);
  });
  it("matches completely erases", () => {
    expect(riskyWords(["it completely erases smell"])).toEqual(["completely erases"]);
  });
  it("does not match bestie", () => {
    expect(riskyWords(["bestie"])).toEqual([]);
  });
  it("matches healthy case-insensitively", () => {
    expect(riskyWords(["Healthy cats"])).toEqual(["healthy"]);
  });
  it("dedupes distinct matches", () => {
    expect(riskyWords(["best best"])).toEqual(["best"]);
  });
  it("matches eradicated", () => {
    expect(riskyWords(["It completely eradicated the odor"])).toContain("eradicated");
  });
  it("does not match eliminates standalone", () => {
    expect(riskyWords(["Eliminates litter smell"])).toEqual([]);
  });
  it("matches kills bacteria", () => {
    expect(riskyWords(["kills bacteria fast"])).toContain("kills bacteria");
  });
  it("matches cure", () => {
    expect(riskyWords(["a cure for smell"])).toContain("cure");
  });
  it("does not match secure (cure inside secure)", () => {
    expect(riskyWords(["Secure your litter box"])).toEqual([]);
  });
  it("does not match accurate", () => {
    expect(riskyWords(["accurate sound meter"])).toEqual([]);
  });
  it("does not match okay", () => {
    expect(riskyWords(["Her cats were okay with it"])).toEqual([]);
  });
  it("does not match guarantee", () => {
    expect(riskyWords(["Lifetime fan guarantee"])).toEqual([]);
  });
});

describe("eliminate rule", () => {
  it("plain eliminate is not flagged", () => {
    expect(riskyWords(["This little air purifier really works to eliminate the litter box odor."])).toEqual([]);
  });
  it("completely eliminates is still flagged", () => {
    expect(riskyWords(["It completely eliminates the odor."])).toContain("completely eliminates");
  });
  it("completely eradicated is still flagged", () => {
    expect(riskyWords(["It completely eradicated the odor."])).toContain("eradicated");
  });
});

describe("tiktokCheckDetails", () => {
  it("returns nine checks in union order", () => {
    const d = tiktokCheckDetails(measures(), facts());
    expect(d.map(x => x.id)).toEqual(["opening", "framing", "words", "safebox", "captions", "spoken", "length", "music", "claims"]);
  });

  function byId(d: ReturnType<typeof tiktokCheckDetails>, id: string) {
    return d.find(x => x.id === id)!;
  }

  it("opening good", () => {
    const d = tiktokCheckDetails(measures(), facts({ stillTimes: [0], blackTimes: [], cardTimes: [] }));
    expect(byId(d, "opening").status).toBe("good");
    expect(byId(d, "opening").measured).toBe("Opens on real footage");
  });
  it("opening bad with realAt", () => {
    const d = tiktokCheckDetails(measures(), facts({ stillTimes: [0, 4], blackTimes: [0], cardTimes: [] }));
    expect(byId(d, "opening").status).toBe("bad");
    expect(byId(d, "opening").measured).toBe("Black screen or logo until 4.0s");
  });
  it("opening bad without realAt", () => {
    const d = tiktokCheckDetails(measures(), facts({ stillTimes: [0], blackTimes: [0], cardTimes: [] }));
    expect(byId(d, "opening").status).toBe("bad");
    expect(byId(d, "opening").measured).toBe("Black screen or logo for the whole opening");
  });
  it("opening unchecked", () => {
    const d = tiktokCheckDetails(measures(), facts({ stillTimes: [] }));
    expect(byId(d, "opening").status).toBe("unchecked");
    expect(byId(d, "opening").measured).toBe("Not checked yet");
  });

  it("framing unchecked when cutTimes missing", () => {
    const d = tiktokCheckDetails(measures(), facts());
    expect(byId(d, "framing").status).toBe("unchecked");
    expect(byId(d, "framing").measured).toBe("Not checked yet");
  });
  it("framing bad when cutTimes not empty", () => {
    const d = tiktokCheckDetails(measures(), facts({ cutTimes: [0.5, 1] }));
    expect(byId(d, "framing").status).toBe("bad");
    expect(byId(d, "framing").measured).toBe("Words or the subject are cut off at 0.5s");
  });
  it("framing bad when coveredTimes not empty", () => {
    const d = tiktokCheckDetails(measures(), facts({ cutTimes: [], coveredTimes: [2.0] }));
    expect(byId(d, "framing").status).toBe("bad");
    expect(byId(d, "framing").measured).toBe("Captions cover words in the picture at 2.0s");
  });
  it("framing good when nothing cut off", () => {
    const d = tiktokCheckDetails(measures(), facts({ cutTimes: [], coveredTimes: [] }));
    expect(byId(d, "framing").status).toBe("good");
    expect(byId(d, "framing").measured).toBe("Nothing cut off in the opening");
  });

  it("words good", () => {
    const d = tiktokCheckDetails(measures({ firstTextAt: 0.5, openingText: "hello there" }), facts());
    expect(byId(d, "words").status).toBe("good");
    expect(byId(d, "words").measured).toBe("Hook text is up in the first second");
  });
  it("words bad no text", () => {
    const d = tiktokCheckDetails(measures({ firstTextAt: null }), facts());
    expect(byId(d, "words").status).toBe("bad");
    expect(byId(d, "words").measured).toBe("No hook text in the first second");
  });
  it("words bad late", () => {
    const d = tiktokCheckDetails(measures({ firstTextAt: 2, openingText: "hi" }), facts());
    expect(byId(d, "words").status).toBe("bad");
  });
  it("words bad over 7 words", () => {
    const d = tiktokCheckDetails(measures({ firstTextAt: 0.5, openingText: "one two three four five six seven eight" }), facts(), { ...BUILT_IN_VALUES, hookWordsMax: 7 });
    expect(byId(d, "words").status).toBe("bad");
    expect(byId(d, "words").measured).toBe("Hook text is over 7 words");
  });
  it("words good with joined titles each short", () => {
    const d = tiktokCheckDetails(measures({ firstTextAt: 0.5, openingText: "one two / three four" }), facts());
    expect(byId(d, "words").status).toBe("good");
  });

  it("safebox unchecked when null", () => {
    const d = tiktokCheckDetails(measures(), facts({ outsideBox: null }));
    expect(byId(d, "safebox").status).toBe("unchecked");
    expect(byId(d, "safebox").measured).toBe("No text on the video yet");
  });
  it("safebox good when empty", () => {
    const d = tiktokCheckDetails(measures(), facts({ outsideBox: [] }));
    expect(byId(d, "safebox").status).toBe("good");
    expect(byId(d, "safebox").measured).toBe("All text is inside the safe box");
  });
  it("safebox bad when outside", () => {
    const d = tiktokCheckDetails(measures(), facts({ outsideBox: ["some text"] }));
    expect(byId(d, "safebox").status).toBe("bad");
    expect(byId(d, "safebox").measured).toBe("Text can reach under TikTok's buttons");
  });

  it("captions good", () => {
    const d = tiktokCheckDetails(measures({ hasCaptions: true }), facts());
    expect(byId(d, "captions").status).toBe("good");
    expect(byId(d, "captions").measured).toBe("Subtitles are on");
  });
  it("captions bad", () => {
    const d = tiktokCheckDetails(measures({ hasCaptions: false }), facts());
    expect(byId(d, "captions").status).toBe("bad");
    expect(byId(d, "captions").measured).toBe("No subtitles (needed if anyone speaks)");
  });

  it("spoken unchecked without captions", () => {
    const d = tiktokCheckDetails(measures({ hasCaptions: false }), facts());
    expect(byId(d, "spoken").status).toBe("unchecked");
    expect(byId(d, "spoken").measured).toBe("Make captions to check this");
  });
  it("spoken good early", () => {
    const d = tiktokCheckDetails(measures({ hasCaptions: true, firstWordAt: 2 }), facts());
    expect(byId(d, "spoken").status).toBe("good");
    expect(byId(d, "spoken").measured).toBe("Speech starts in the first 3s");
  });
  it("spoken bad late", () => {
    const d = tiktokCheckDetails(measures({ hasCaptions: true, firstWordAt: 5 }), facts());
    expect(byId(d, "spoken").status).toBe("bad");
    expect(byId(d, "spoken").measured).toBe("First spoken words at 5.0s");
  });

  it("length good", () => {
    const d = tiktokCheckDetails(measures(), facts({ duration: 12 }));
    expect(byId(d, "length").status).toBe("good");
    expect(byId(d, "length").measured).toBe("12s long");
  });
  it("length bad", () => {
    const d = tiktokCheckDetails(measures(), facts({ duration: 235 }));
    expect(byId(d, "length").status).toBe("bad");
    expect(byId(d, "length").measured).toBe("235s long (aim for 7 to 30)");
  });
  it("length review 175s note", () => {
    const d = tiktokCheckDetails(measures(), facts({ duration: 175, kind: "review" }));
    expect(byId(d, "length").status).toBe("bad");
    expect(byId(d, "length").target).toBe("15 to 36 seconds (review or demo)");
    expect(byId(d, "length").measured).toBe("175s long (aim for 15 to 36)");
    expect(byId(d, "length").note).toBe("Cut about 2 min 19 s. Never pad.");
  });
  it("length cat 20s bad", () => {
    const d = tiktokCheckDetails(measures(), facts({ duration: 20, kind: "cat" }));
    expect(byId(d, "length").status).toBe("bad");
    expect(byId(d, "length").target).toBe("7 to 15 seconds (cat clip)");
    expect(byId(d, "length").measured).toBe("20s long (aim for 7 to 15)");
    expect(byId(d, "length").note).toBe("Cut about 5 s. Never pad.");
  });
  it("length review 20s good", () => {
    const d = tiktokCheckDetails(measures(), facts({ duration: 20, kind: "review" }));
    expect(byId(d, "length").status).toBe("good");
    expect(byId(d, "length").measured).toBe("20s long");
    expect(byId(d, "length").note).toBeNull();
  });

  it("music good", () => {
    const d = tiktokCheckDetails(measures(), facts({ musicTrack: false }));
    expect(byId(d, "music").status).toBe("good");
    expect(byId(d, "music").measured).toBe("No music added");
  });
  it("music bad", () => {
    const d = tiktokCheckDetails(measures(), facts({ musicTrack: true }));
    expect(byId(d, "music").status).toBe("bad");
    expect(byId(d, "music").measured).toBe("A music track is in the video");
  });

  it("claims unchecked blank", () => {
    const d = tiktokCheckDetails(measures(), facts({ textLines: ["", "  "] }));
    expect(byId(d, "claims").status).toBe("unchecked");
    expect(byId(d, "claims").measured).toBe("No on-screen text to check");
  });
  it("claims good", () => {
    const d = tiktokCheckDetails(measures(), facts({ textLines: ["hello world"] }));
    expect(byId(d, "claims").status).toBe("good");
    expect(byId(d, "claims").measured).toBe("No risky claim words on screen or said");
  });
  it("claims bad", () => {
    const d = tiktokCheckDetails(measures(), facts({ textLines: ["the best 100%"] }));
    expect(byId(d, "claims").status).toBe("bad");
    expect(byId(d, "claims").measured).toBe('Risky words on screen or said: "best", "100%"');
  });
  it("claims spoken-only risky word flagged", () => {
    const d = tiktokCheckDetails(measures(), facts({ textLines: [], spokenLines: ["It completely eradicated the odor"] }));
    expect(byId(d, "claims").status).toBe("bad");
    expect(byId(d, "claims").measured).toContain("eradicated");
    expect(byId(d, "claims").measured).toContain("on screen or said");
  });

  it("spelling detail carries found phrases in find", () => {
    const values = { ...BUILT_IN_VALUES, wrongSpellings: ["purified air"] };
    const d = tiktokCheckDetails(measures(), facts({ textLines: ["Purified air is great"] }), values);
    expect(byId(d, "spelling").find).toEqual(["purified air"]);
  });
  it("spelling detail has no find when nothing found", () => {
    const values = { ...BUILT_IN_VALUES, wrongSpellings: ["purified air"] };
    const d = tiktokCheckDetails(measures(), facts({ textLines: ["hello world"] }), values);
    expect(d.find(x => x.id === "spelling")).toBeUndefined();
  });
  it("spelling ignores spoken lines", () => {
    const values = { ...BUILT_IN_VALUES, wrongSpellings: ["purified air"] };
    const d = tiktokCheckDetails(measures(), facts({ textLines: [], spokenLines: ["Purified air is great"] }), values);
    expect(d.find(x => x.id === "spelling")).toBeUndefined();
  });
  it("spelling bad when wrong spelling in textLines", () => {
    const values = { ...BUILT_IN_VALUES, wrongSpellings: ["purified air"] };
    const d = tiktokCheckDetails(measures(), facts({ textLines: ["Purified air is great"] }), values);
    expect(byId(d, "spelling").status).toBe("bad");
  });

  it("too long reorders first ids and sets badges", () => {
    const d = tiktokCheckDetails(
      measures({ firstTextAt: null, hasCaptions: false }),
      facts({ duration: 235, textLines: ["the best 100%"] }),
    );
    expect(d.slice(0, 4).map(x => x.id)).toEqual(["length", "words", "captions", "claims"]);
    expect(byId(d, "length").badge).toBe("Do this first");
    expect(byId(d, "words").badge).toBe("After you cut");
    expect(byId(d, "captions").badge).toBe("After you cut");
    expect(byId(d, "claims").badge).toBe("After you cut");
  });

  it("too long passing claims row gets no badge", () => {
    const d = tiktokCheckDetails(
      measures({ firstTextAt: null, hasCaptions: false }),
      facts({ duration: 235, textLines: ["hello world"] }),
    );
    expect(byId(d, "claims").status).toBe("good");
    expect(byId(d, "claims").badge).toBeUndefined();
  });

  it("within range keeps old order and no badges", () => {
    const d = tiktokCheckDetails(measures(), facts({ duration: 12 }));
    expect(d.map(x => x.id)).toEqual(["opening", "framing", "words", "safebox", "captions", "spoken", "length", "music", "claims"]);
    expect(d.every(x => x.badge === undefined)).toBe(true);
  });
});
