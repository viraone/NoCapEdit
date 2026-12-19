import { describe, it, expect, vi } from "vitest";
import { saveReference, approvedSamples, type Section } from "@/lib/coach/reference";

function makeStore() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
    clear: () => { map.clear(); },
    map,
  };
}

function makeSection(label: string, seconds: number, words: string, ok = true): Section {
  return {
    key: `key-${label}-${seconds}`,
    label,
    written: words,
    heard: words,
    ok,
    parts: [{ assetId: "a", inPoint: 0, outPoint: seconds, speed: 1 }],
  };
}

describe("approvedSamples rule filtering", () => {
  it("does not return a liked 15s piece", () => {
    const store = makeStore();
    vi.stubGlobal("localStorage", store);
    const section = makeSection("Proof", 15, "This is a long piece of text that exceeds ten seconds.");
    saveReference("p1", [section]);
    const samples = approvedSamples();
    expect(samples.find((s) => s.words === section.written)).toBeUndefined();
    vi.unstubAllGlobals();
  });

  it("returns a liked 15s piece after rulesOffEverywhere includes long", () => {
    const store = makeStore();
    vi.stubGlobal("localStorage", store);
    const section = makeSection("Proof", 15, "This is a long piece of text that exceeds ten seconds.");
    saveReference("p1", [section]);
    localStorage.setItem("nocap.coachRulesOff", JSON.stringify(["long"]));
    const samples = approvedSamples();
    expect(samples.find((s) => s.words === section.written)).toBeDefined();
    vi.unstubAllGlobals();
  });

  it("returns a liked short clean Proof piece", () => {
    const store = makeStore();
    vi.stubGlobal("localStorage", store);
    const section = makeSection("Proof", 5, "It works great.");
    saveReference("p1", [section]);
    const samples = approvedSamples();
    expect(samples.find((s) => s.words === section.written)).toBeDefined();
    vi.unstubAllGlobals();
  });
});
