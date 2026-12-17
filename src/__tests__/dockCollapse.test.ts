import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  DOCK_CHROME_H,
  dockHeightFor,
  readStoredDockCollapsed,
  storeDockCollapsed,
} from "@/components/timeline/dockLayout";

const COLLAPSED_KEY = "reelflow.timelineCollapsed";

function makeFakeStorage(overrides: Partial<Storage> = {}): Storage {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    clear: () => {
      map.clear();
    },
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    get length() {
      return map.size;
    },
    ...overrides,
  } as Storage;
}

describe("dock collapse persistence", () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, "localStorage", {
      value: makeFakeStorage(),
      configurable: true,
    });
  });

  afterEach(() => {
    delete (globalThis as Record<string, unknown>).localStorage;
  });

  it("defaults to false when storage is empty", () => {
    expect(readStoredDockCollapsed()).toBe(false);
  });

  it("stores true and reads back true", () => {
    storeDockCollapsed(true);
    expect(readStoredDockCollapsed()).toBe(true);
    expect(localStorage.getItem(COLLAPSED_KEY)).toBe("1");
  });

  it("stores false and removes the key", () => {
    storeDockCollapsed(true);
    storeDockCollapsed(false);
    expect(readStoredDockCollapsed()).toBe(false);
    expect(localStorage.getItem(COLLAPSED_KEY)).toBeNull();
  });

  it("reads false for a non-1 stored value", () => {
    localStorage.setItem(COLLAPSED_KEY, "banana");
    expect(readStoredDockCollapsed()).toBe(false);
  });

  it("reads false when getItem throws", () => {
    Object.defineProperty(globalThis, "localStorage", {
      value: makeFakeStorage({
        getItem: () => {
          throw new Error("boom");
        },
      }),
      configurable: true,
    });
    expect(readStoredDockCollapsed()).toBe(false);
  });

  it("reads false and does not throw when localStorage is absent", () => {
    delete (globalThis as Record<string, unknown>).localStorage;
    expect(readStoredDockCollapsed()).toBe(false);
    expect(() => storeDockCollapsed(true)).not.toThrow();
  });

  it("dockHeightFor returns chrome height when collapsed", () => {
    expect(dockHeightFor(true, 400)).toBe(DOCK_CHROME_H);
  });

  it("dockHeightFor returns expanded height when not collapsed", () => {
    expect(dockHeightFor(false, 400)).toBe(400);
  });
});
