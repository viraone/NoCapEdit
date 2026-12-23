import { describe, expect, it } from "vitest";
import {
  modelSees,
  noteModelSees,
  pictureModel,
  recentModels,
  rememberModel,
  setPictureModel,
} from "@/lib/ai/modelMemory";

type Store = { getItem(k: string): string | null; setItem(k: string, v: string): void };

function fakeStore(initial: Record<string, string> = {}): Store & { data: Map<string, string> } {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    data,
    getItem(k: string) {
      return data.has(k) ? data.get(k)! : null;
    },
    setItem(k: string, v: string) {
      data.set(k, v);
    },
  };
}

describe("recentModels", () => {
  it("rememberModel dedupes and keeps newest first", () => {
    const store = fakeStore();
    rememberModel("a/1", store);
    rememberModel("b/2", store);
    rememberModel("a/1", store);
    expect(recentModels(store)).toEqual(["a/1", "b/2"]);
  });

  it("remembering 7 different ids keeps the 5 newest", () => {
    const store = fakeStore();
    for (let i = 0; i < 7; i += 1) {
      rememberModel(`m/${i}`, store);
    }
    expect(recentModels(store)).toEqual(["m/6", "m/5", "m/4", "m/3", "m/2"]);
  });

  it("rememberModel ignores an invalid id", () => {
    const store = fakeStore();
    rememberModel("has space", store);
    expect(recentModels(store)).toEqual([]);
  });

  it("recentModels returns [] for bad json", () => {
    const store = fakeStore({ "nocap.aiModelRecents.v1": "not json" });
    expect(recentModels(store)).toEqual([]);
  });
});

describe("modelSees", () => {
  it("noteModelSees saves and modelSees reads", () => {
    const store = fakeStore();
    noteModelSees("a/1", false, store);
    expect(modelSees("a/1", store)).toBe(false);
    expect(modelSees("zz/9", store)).toBeNull();
    expect(modelSees("constructor", fakeStore())).toBeNull();
  });

  it("noting 32 ids keeps 30 and drops the first two", () => {
    const store = fakeStore();
    for (let i = 0; i < 32; i += 1) {
      noteModelSees(`m/${i}`, true, store);
    }
    expect(modelSees("m/0", store)).toBeNull();
    expect(modelSees("m/1", store)).toBeNull();
    expect(modelSees("m/2", store)).toBe(true);
    expect(modelSees("m/31", store)).toBe(true);
  });

  it("noteModelSees overwrites an existing value", () => {
    const store = fakeStore();
    noteModelSees("a/1", false, store);
    noteModelSees("a/1", true, store);
    expect(modelSees("a/1", store)).toBe(true);
  });
});

describe("pictureModel", () => {
  it("setPictureModel then pictureModel round-trips", () => {
    const store = fakeStore();
    setPictureModel("x/vision", store);
    expect(pictureModel(store)).toBe("x/vision");
    setPictureModel(null, store);
    expect(pictureModel(store)).toBeNull();
  });

  it("setPictureModel ignores an invalid id", () => {
    const store = fakeStore();
    setPictureModel("x/vision", store);
    setPictureModel("bad id", store);
    expect(pictureModel(store)).toBe("x/vision");
  });
});

describe("null store", () => {
  it("readers give empty values and writers do not throw", () => {
    expect(recentModels(null)).toEqual([]);
    expect(modelSees("a/1", null)).toBeNull();
    expect(pictureModel(null)).toBeNull();
    expect(() => rememberModel("a/1", null)).not.toThrow();
    expect(() => noteModelSees("a/1", true, null)).not.toThrow();
    expect(() => setPictureModel("x/vision", null)).not.toThrow();
  });
});
