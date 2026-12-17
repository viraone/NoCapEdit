import { describe, it, expect } from "vitest";
import { riskyWords, wrongSpellings, tiktokCheckDetails } from "@/lib/coach/tiktokChecks";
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

function byId(d: ReturnType<typeof tiktokCheckDetails>, id: string) {
  return d.find(x => x.id === id)!;
}

describe("riskyWords with extra", () => {
  it("no extra means no match", () => {
    expect(riskyWords(["this is antimicrobial"])).toEqual([]);
  });
  it("extra matches", () => {
    expect(riskyWords(["this is antimicrobial"], ["antimicrobial"])).toEqual(["antimicrobial"]);
  });
  it("phrase with whitespace matches as written", () => {
    expect(riskyWords(["this is germ  free"], ["germ free"])).toEqual(["germ  free"]);
  });
  it("regex chars escaped", () => {
    expect(riskyWords(["this is a.b"], ["a.b"])).toEqual(["a.b"]);
    expect(riskyWords(["this is axb"], ["a.b"])).toEqual([]);
  });
});

describe("wrongSpellings", () => {
  it("matches phrase", () => {
    expect(wrongSpellings(["a purified air filter"], ["purified air"])).toEqual(["purified air"]);
  });
  it("case-insensitive", () => {
    expect(wrongSpellings(["Purrified Air"], ["purified air"])).toEqual([]);
  });
  it("empty list", () => {
    expect(wrongSpellings(["anything"], [])).toEqual([]);
  });
});

describe("tiktokCheckDetails with playbook values", () => {
  it("words good with built-in 8 max", () => {
    const d = tiktokCheckDetails(
      measures({ firstTextAt: 0.5, openingText: "one two three four five six seven eight" }),
      facts(),
    );
    expect(byId(d, "words").status).toBe("good");
  });
  it("words bad with hookWordsMax 7", () => {
    const d = tiktokCheckDetails(
      measures({ firstTextAt: 0.5, openingText: "one two three four five six seven eight" }),
      facts(),
      { ...BUILT_IN_VALUES, hookWordsMax: 7 },
    );
    expect(byId(d, "words").status).toBe("bad");
    expect(byId(d, "words").measured).toBe("Hook text is over 7 words");
  });
  it("spelling detail when wrongSpellings match", () => {
    const d = tiktokCheckDetails(
      measures(),
      facts({ textLines: ["a purified air filter"] }),
      { ...BUILT_IN_VALUES, wrongSpellings: ["purified air"] },
    );
    const sp = d.find(x => x.id === "spelling");
    expect(sp).toBeDefined();
    expect(sp!.status).toBe("bad");
  });
  it("no spelling detail with built-in values", () => {
    const d = tiktokCheckDetails(
      measures(),
      facts({ textLines: ["a purified air filter"] }),
    );
    expect(d.find(x => x.id === "spelling")).toBeUndefined();
  });
  it("spoken bad when neverOpenOn matches first spoken line", () => {
    const d = tiktokCheckDetails(
      measures({ hasCaptions: true, firstWordAt: 1 }),
      facts({ spokenLines: ["Instead of buying a filter…"] }),
      { ...BUILT_IN_VALUES, neverOpenOn: ["instead of"] },
    );
    expect(byId(d, "spoken").status).toBe("bad");
    expect(byId(d, "spoken").measured).toBe('Opens on "instead of"');
  });
  it("spoken good when first spoken line does not match neverOpenOn", () => {
    const d = tiktokCheckDetails(
      measures({ hasCaptions: true, firstWordAt: 1 }),
      facts({ spokenLines: ["This little purifier works"] }),
      { ...BUILT_IN_VALUES, neverOpenOn: ["instead of"] },
    );
    expect(byId(d, "spoken").status).toBe("good");
  });
});
