import { afterEach, describe, expect, it, vi } from "vitest";
import { loadRecap, saveHook, saveRecap, saveTitles } from "@/lib/recap/recapNames";
import { DEFAULT_SHOT } from "@/lib/recap/hook";

describe("recapNames", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("round trips names and closing", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
      removeItem: (k: string) => { store.delete(k); },
      clear: () => { store.clear(); },
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      get length() { return store.size; },
    });

    const projectId = "p1";
    const names = { 0: "Alice", 1: "Bob" };
    const closing = "Bye";
    saveRecap(projectId, { names, closing });
    const loaded = loadRecap(projectId);
    expect(loaded.names).toEqual(names);
    expect(loaded.closing).toBe(closing);
  });

  it("keeps moment names when the other choices are saved, and adds to them", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
    });

    saveTitles("p9", { "10": "First" });
    saveRecap("p9", { names: { 0: "Alice" }, closing: "Bye" });
    saveTitles("p9", { "20": "Second" });
    expect(loadRecap("p9")).toEqual({
      names: { 0: "Alice" },
      closing: "Bye",
      titles: { "10": "First", "20": "Second" },
      hookWords: "",
      shotSeconds: DEFAULT_SHOT,
    });
  });

  it("saves hook words and the venue shot without dropping names, closing or titles", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
    });

    saveTitles("p10", { "10": "First" });
    saveRecap("p10", { names: { 0: "Alice" }, closing: "Bye" });
    saveHook("p10", { hookWords: "You will not believe this", shotSeconds: 2 });

    expect(loadRecap("p10")).toEqual({
      names: { 0: "Alice" },
      closing: "Bye",
      titles: { "10": "First" },
      hookWords: "You will not believe this",
      shotSeconds: 2,
    });

    // Saving the names again keeps the hook.
    saveRecap("p10", { names: { 0: "Bob" }, closing: "Later" });
    const loaded = loadRecap("p10");
    expect(loaded.names).toEqual({ 0: "Bob" });
    expect(loaded.hookWords).toBe("You will not believe this");
    expect(loaded.shotSeconds).toBe(2);

    // Saving new titles keeps it too.
    saveTitles("p10", { "20": "Second" });
    expect(loadRecap("p10").hookWords).toBe("You will not believe this");
    expect(loadRecap("p10").shotSeconds).toBe(2);
  });

  it("falls back for missing or bad hook values", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
    });

    store.set("reelflow.recap.p11", JSON.stringify({ hookWords: 42, shotSeconds: "2" }));
    const bad = loadRecap("p11");
    expect(bad.hookWords).toBe("");
    expect(bad.shotSeconds).toBe(DEFAULT_SHOT);

    store.set("reelflow.recap.p11", JSON.stringify({ hookWords: "hi", shotSeconds: -1 }));
    expect(loadRecap("p11").shotSeconds).toBe(DEFAULT_SHOT);
  });

  it("bad JSON gives empty result", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
      removeItem: (k: string) => { store.delete(k); },
      clear: () => { store.clear(); },
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      get length() { return store.size; },
    });

    const projectId = "p2";
    store.set(`reelflow.recap.${projectId}`, "not json");
    const loaded = loadRecap(projectId);
    expect(loaded.names).toEqual({});
    expect(loaded.closing).toBeNull();
  });

  it("no localStorage does not throw", () => {
    vi.stubGlobal("localStorage", undefined);
    const projectId = "p3";
    expect(() => saveRecap(projectId, { names: {}, closing: "x" })).not.toThrow();
    const loaded = loadRecap(projectId);
    expect(loaded.names).toEqual({});
    expect(loaded.closing).toBeNull();
  });

  it("non-string values are dropped", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
      removeItem: (k: string) => { store.delete(k); },
      clear: () => { store.clear(); },
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      get length() { return store.size; },
    });

    const projectId = "p4";
    store.set(`reelflow.recap.${projectId}`, JSON.stringify({
      names: { 0: "Alice", 1: 123, 2: null, 3: "Bob" },
      closing: "End",
    }));
    const loaded = loadRecap(projectId);
    expect(loaded.names).toEqual({ 0: "Alice", 3: "Bob" });
    expect(loaded.closing).toBe("End");
  });
});
