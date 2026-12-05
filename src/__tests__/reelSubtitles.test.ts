import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  clipsSignature,
  readMemory,
  saveFound,
  saveChoice,
  wantsSubtitles,
  shouldAskUser,
  reelCaptionSettings,
} from "@/lib/edit/reelSubtitles";
import type { Clip, VideoProject } from "@/lib/models/project";

const STORAGE_KEY = "reelflow.reelSubtitles";

function makeStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => map.clear(),
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    get length() {
      return map.size;
    },
  };
}

function clip(assetId: string, inPoint: number, outPoint: number): Clip {
  return { assetId, inPoint, outPoint } as unknown as Clip;
}

function source(
  id: string,
  clips: Clip[],
  visible: boolean
): Pick<VideoProject, "id" | "clips" | "captions"> {
  return {
    id,
    clips,
    captions: {
      visible,
      showTranslated: false,
      sourceLanguage: "en",
      targetLanguage: "es",
    },
  };
}

let storage: ReturnType<typeof makeStorage>;

beforeEach(() => {
  storage = makeStorage();
  vi.stubGlobal("localStorage", storage);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("clipsSignature", () => {
  it("is equal for equal clips", () => {
    const a = [clip("a", 0, 10), clip("b", 5, 15)];
    const b = [clip("a", 0, 10), clip("b", 5, 15)];
    expect(clipsSignature(a)).toBe(clipsSignature(b));
  });

  it("changes on trim", () => {
    const a = [clip("a", 0, 10)];
    const b = [clip("a", 0, 11)];
    expect(clipsSignature(a)).not.toBe(clipsSignature(b));
  });

  it("changes on reorder", () => {
    const a = [clip("a", 0, 10), clip("b", 5, 15)];
    const b = [clip("b", 5, 15), clip("a", 0, 10)];
    expect(clipsSignature(a)).not.toBe(clipsSignature(b));
  });
});

describe("memory round-trip", () => {
  it("remembered found yes turns visible off", () => {
    const src = source("p1", [clip("a", 0, 10)], true);
    const sig = clipsSignature(src.clips);
    saveFound("p1", sig, "yes");
    const result = reelCaptionSettings(src);
    expect(result.visible).toBe(false);
  });

  it("choice of true beats found yes", () => {
    const src = source("p1", [clip("a", 0, 10)], false);
    const sig = clipsSignature(src.clips);
    saveFound("p1", sig, "yes");
    saveChoice("p1", sig, true);
    const result = reelCaptionSettings(src);
    expect(result.visible).toBe(true);
  });

  it("unsure leaves visible as source (true)", () => {
    const src = source("p1", [clip("a", 0, 10)], true);
    const sig = clipsSignature(src.clips);
    saveFound("p1", sig, "unsure");
    const result = reelCaptionSettings(src);
    expect(result.visible).toBe(true);
  });

  it("unsure leaves visible as source (false)", () => {
    const src = source("p1", [clip("a", 0, 10)], false);
    const sig = clipsSignature(src.clips);
    saveFound("p1", sig, "unsure");
    const result = reelCaptionSettings(src);
    expect(result.visible).toBe(false);
  });

  it("no leaves visible as source (true)", () => {
    const src = source("p1", [clip("a", 0, 10)], true);
    const sig = clipsSignature(src.clips);
    saveFound("p1", sig, "no");
    const result = reelCaptionSettings(src);
    expect(result.visible).toBe(true);
  });

  it("no leaves visible as source (false)", () => {
    const src = source("p1", [clip("a", 0, 10)], false);
    const sig = clipsSignature(src.clips);
    saveFound("p1", sig, "no");
    const result = reelCaptionSettings(src);
    expect(result.visible).toBe(false);
  });

  it("changed clips make memory out of date", () => {
    const src = source("p1", [clip("a", 0, 10)], true);
    const sig = clipsSignature(src.clips);
    saveFound("p1", sig, "yes");
    saveChoice("p1", sig, true);
    const changed = source("p1", [clip("a", 0, 11)], true);
    const mem = readMemory("p1", clipsSignature(changed.clips));
    expect(mem.found).toBeNull();
    expect(mem.choice).toBeNull();
  });

  it("saving a field with a new sig drops the other field", () => {
    const src = source("p1", [clip("a", 0, 10)], true);
    const sig = clipsSignature(src.clips);
    saveFound("p1", sig, "yes");
    saveChoice("p1", sig, true);
    const newSig = clipsSignature([clip("a", 0, 11)]);
    saveChoice("p1", newSig, false);
    const mem = readMemory("p1", newSig);
    expect(mem.found).toBeNull();
    expect(mem.choice).toBe(false);
  });
});

describe("edge cases", () => {
  it("broken JSON in storage does not throw", () => {
    storage.setItem(STORAGE_KEY, "{not json");
    const src = source("p1", [clip("a", 0, 10)], true);
    expect(() => reelCaptionSettings(src)).not.toThrow();
    expect(reelCaptionSettings(src).visible).toBe(true);
  });

  it("no localStorage at all does not throw", () => {
    vi.unstubAllGlobals();
    const src = source("p1", [clip("a", 0, 10)], true);
    expect(() => reelCaptionSettings(src)).not.toThrow();
    expect(() => saveFound("p1", "sig", "yes")).not.toThrow();
    expect(() => saveChoice("p1", "sig", true)).not.toThrow();
    expect(() => readMemory("p1", "sig")).not.toThrow();
  });

  it("does not mutate the source object", () => {
    const src = source("p1", [clip("a", 0, 10)], true);
    const sig = clipsSignature(src.clips);
    saveFound("p1", sig, "yes");
    const before = JSON.parse(JSON.stringify(src));
    reelCaptionSettings(src);
    expect(src).toEqual(before);
  });
});

describe("shouldAskUser", () => {
  it("true only for found yes with no choice", () => {
    expect(shouldAskUser({ sig: "s", found: "yes", choice: null })).toBe(true);
    expect(shouldAskUser({ sig: "s", found: "yes", choice: true })).toBe(false);
    expect(shouldAskUser({ sig: "s", found: "yes", choice: false })).toBe(false);
    expect(shouldAskUser({ sig: "s", found: "unsure", choice: null })).toBe(false);
    expect(shouldAskUser({ sig: "s", found: "no", choice: null })).toBe(false);
    expect(shouldAskUser({ sig: "s", found: null, choice: null })).toBe(false);
  });
});

describe("wantsSubtitles", () => {
  it("choice wins over found", () => {
    expect(wantsSubtitles({ sig: "s", found: "yes", choice: true })).toBe(true);
    expect(wantsSubtitles({ sig: "s", found: "yes", choice: false })).toBe(false);
  });

  it("found yes with no choice returns false", () => {
    expect(wantsSubtitles({ sig: "s", found: "yes", choice: null })).toBe(false);
  });

  it("unsure/no/null return null", () => {
    expect(wantsSubtitles({ sig: "s", found: "unsure", choice: null })).toBeNull();
    expect(wantsSubtitles({ sig: "s", found: "no", choice: null })).toBeNull();
    expect(wantsSubtitles({ sig: "s", found: null, choice: null })).toBeNull();
  });
});
