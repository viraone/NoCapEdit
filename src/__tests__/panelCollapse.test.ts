import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { readStoredPanelOpen, storePanelOpen } from "@/components/panels/panelLayout";

const original = globalThis.localStorage;

function makeStorage(): Storage {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => {
      map.clear();
    },
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    get length() {
      return map.size;
    },
  };
}

describe("panelLayout", () => {
  beforeEach(() => {
    globalThis.localStorage = makeStorage();
  });

  afterEach(() => {
    globalThis.localStorage = original;
  });

  it("defaults to open when nothing is stored", () => {
    expect(readStoredPanelOpen()).toBe(true);
  });

  it("stores collapsed and reads it back", () => {
    storePanelOpen(false);
    expect(readStoredPanelOpen()).toBe(false);
  });

  it("stores open and removes the key", () => {
    storePanelOpen(false);
    storePanelOpen(true);
    expect(globalThis.localStorage.getItem("reelflow.panelOpen")).toBeNull();
    expect(readStoredPanelOpen()).toBe(true);
  });

  it("survives storage that throws", () => {
    globalThis.localStorage = {
      getItem: () => {
        throw new Error("nope");
      },
      setItem: () => {
        throw new Error("nope");
      },
      removeItem: () => {
        throw new Error("nope");
      },
      clear: () => {},
      key: () => null,
      length: 0,
    };
    expect(readStoredPanelOpen()).toBe(true);
    expect(() => storePanelOpen(false)).not.toThrow();
  });
});
