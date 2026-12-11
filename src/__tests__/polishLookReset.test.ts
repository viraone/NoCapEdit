import { describe, it, expect, beforeEach, vi } from "vitest";
import { loadPolish, DEFAULT_POLISH, LOOK_RESET_KEY } from "@/lib/recap/polish";

describe("polish look reset", () => {
  let store: Record<string, string>;

  beforeEach(() => {
    store = {};
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store[key] ?? null,
      setItem: (key: string, value: string) => {
        store[key] = value;
      },
      removeItem: (key: string) => {
        delete store[key];
      },
      clear: () => {
        store = {};
      },
    });
  });

  it("resets titleStyle and endStyle to bold when no flag exists and saved polish exists", () => {
    const saved = {
      titleStyle: "marquee",
      endStyle: "plain",
      music: false,
    };
    localStorage.setItem("reelflow.recap.polish", JSON.stringify(saved));

    const result = loadPolish();

    expect(result.titleStyle).toBe(DEFAULT_POLISH.titleStyle); // "bold"
    expect(result.endStyle).toBe(DEFAULT_POLISH.endStyle); // "bold"
    expect(result.music).toBe(false); // preserved
    expect(localStorage.getItem(LOOK_RESET_KEY)).toBe("1");
    
    // Verify it was saved back
    const stored = JSON.parse(localStorage.getItem("reelflow.recap.polish") || "{}");
    expect(stored.titleStyle).toBe("bold");
    expect(stored.endStyle).toBe("bold");
    expect(stored.music).toBe(false);
  });

  it("keeps saved titleStyle and endStyle when flag exists", () => {
    const saved = {
      titleStyle: "marquee",
      endStyle: "plain",
      music: false,
    };
    localStorage.setItem("reelflow.recap.polish", JSON.stringify(saved));
    localStorage.setItem(LOOK_RESET_KEY, "1");

    const result = loadPolish();

    expect(result.titleStyle).toBe("marquee");
    expect(result.endStyle).toBe("plain");
    expect(result.music).toBe(false);
  });

  it("sets flag and returns defaults when nothing is saved", () => {
    const result = loadPolish();

    expect(result.titleStyle).toBe(DEFAULT_POLISH.titleStyle);
    expect(result.endStyle).toBe(DEFAULT_POLISH.endStyle);
    expect(localStorage.getItem(LOOK_RESET_KEY)).toBe("1");
    // Should not have saved the polish if nothing existed before? 
    // Spec says: "with nothing saved, just set the flag and return defaults."
    // It does not explicitly say to save the polish in this case, only "save the polish... but only when a saved polish existed".
    // So we expect no polish key to be created if it wasn't there.
    expect(localStorage.getItem("reelflow.recap.polish")).toBeNull();
  });
});
