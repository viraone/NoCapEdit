import { describe, expect, it, vi, afterEach } from "vitest";
import { translateTexts, NATIVE_ANSWER_MS } from "@/lib/speech/translator";

vi.mock("@/lib/speech/mlClient", () => ({
  mlRequest: vi.fn(async () => ({ translations: ["hola-m"] })),
}));

const originalTranslator = (globalThis as unknown as { Translator?: unknown }).Translator;

afterEach(() => {
  vi.useRealTimers();
  (globalThis as unknown as { Translator?: unknown }).Translator = originalTranslator;
});

describe("translateTexts with source === target", () => {
  it("copies the text without claiming an engine ran", async () => {
    const result = await translateTexts(["hello", "world"], { source: "en", target: "en" });
    expect(result).toEqual({ translations: ["hello", "world"], engine: "copy" });
  });
  it("copies an empty list too", async () => {
    const result = await translateTexts([], { source: "fr", target: "fr" });
    expect(result).toEqual({ translations: [], engine: "copy" });
  });
});

describe("translateTexts native translator timing", () => {
  it("falls back to the on-device model when the browser translator never answers", async () => {
    vi.useFakeTimers();
    (globalThis as unknown as { Translator?: unknown }).Translator = {
      availability: () => new Promise(() => {}),
      create: () => new Promise(() => {}),
    };
    const promise = translateTexts(["hello"], { source: "en", target: "es" });
    await vi.advanceTimersByTimeAsync(NATIVE_ANSWER_MS + 10);
    const result = await promise;
    expect(result.engine).toBe("marian");
  });

  it("still uses the browser translator when it answers in time", async () => {
    vi.useFakeTimers();
    (globalThis as unknown as { Translator?: unknown }).Translator = {
      availability: () => Promise.resolve("available"),
      create: () =>
        Promise.resolve({
          translate: async () => "hola",
        }),
    };
    const promise = translateTexts(["hello"], { source: "en", target: "es" });
    await vi.advanceTimersByTimeAsync(NATIVE_ANSWER_MS + 10);
    const result = await promise;
    expect(result.engine).toBe("browser");
    expect(result.translations).toEqual(["hola"]);
  });
});
