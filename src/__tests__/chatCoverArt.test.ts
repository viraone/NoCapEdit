import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { VideoProject } from "@/lib/models/project";
import {
  COVER_FONTS,
  COVER_FONT_KEYS,
  COVER_SPOT_Y,
  COVER_STYLES,
  COVER_STYLE_KEYS,
  DEFAULT_COVER_FONT,
  DEFAULT_COVER_STYLE,
  coverBoxHeight,
  coverBoxPad,
  coverLayout,
  coverLineHeight,
  coverProject,
  coverTimes,
  loadCoverFont,
  loadCoverStyle,
  parseCoverFont,
  parseCoverStyle,
  saveCoverFont,
  saveCoverStyle,
  wrapTitle,
} from "@/lib/coach/coverArt";

describe("coverTimes", () => {
  it("returns empty array for invalid input", () => {
    expect(coverTimes(0)).toEqual([]);
    expect(coverTimes(-1)).toEqual([]);
    expect(coverTimes(NaN)).toEqual([]);
    expect(coverTimes(Infinity)).toEqual([]);
  });

  it("calculates times for duration 18", () => {
    expect(coverTimes(18)).toEqual([1, 3, 5, 7, 9, 11, 13, 15, 17]);
  });

  it("calculates times for duration 2", () => {
    expect(coverTimes(2)).toEqual([0.25, 0.75, 1.25, 1.75]);
  });

  it("calculates times for duration 1", () => {
    expect(coverTimes(1)).toEqual([0.25, 0.75]);
  });

  it("calculates times for duration 0.4", () => {
    expect(coverTimes(0.4)).toEqual([0.2]);
  });
});

describe("wrapTitle", () => {
  const measure = (s: string) => s.length * 10;

  it("wraps words within maxLines", () => {
    expect(wrapTitle("a b c d e", measure, 10, 2)).toEqual(["a", "b c d e"]);
  });

  it("handles single long words", () => {
    expect(wrapTitle("verylongword short", measure, 50)).toEqual(["verylongword", "short"]);
  });

  it("returns empty array for empty text", () => {
    expect(wrapTitle("", measure, 100)).toEqual([]);
    expect(wrapTitle("   ", measure, 100)).toEqual([]);
  });

  it("collapses spaces and trims", () => {
    expect(wrapTitle("  a   b  ", measure, 100)).toEqual(["a b"]);
  });
});

describe("coverLayout", () => {
  const measureAt = (s: string, size: number) => s.length * size * 0.6;
  const canvasWidth = 1000;

  it("returns empty for empty title", () => {
    expect(coverLayout("", measureAt, canvasWidth)).toEqual({ lines: [], fontSize: 0 });
    expect(coverLayout("   ", measureAt, canvasWidth)).toEqual({ lines: [], fontSize: 0 });
  });

  it("keeps short titles on one line at max size", () => {
    const result = coverLayout("hi", measureAt, canvasWidth);
    expect(result.lines).toEqual(["HI"]);
    expect(result.fontSize).toBeCloseTo(190);
  });

  it("splits into two lines when needed", () => {
    const result = coverLayout("same shirt", measureAt, canvasWidth);
    expect(result.lines).toEqual(["SAME", "SHIRT"]);
    expect(result.fontSize).toBeCloseTo(190);
  });

  it("shrinks a single very long word to fit", () => {
    const result = coverLayout("supercalifragilisticexpialidocious", measureAt, canvasWidth);
    expect(result.lines).toEqual(["SUPERCALIFRAGILISTICEXPIALIDOCIOUS"]);
    expect(result.fontSize).toBeLessThan(190);
    expect(measureAt(result.lines[0], result.fontSize)).toBeLessThanOrEqual(canvasWidth * 0.86);
  });

  it("picks the three-line split when that gives the largest letters", () => {
    const result = coverLayout("girls named jordan", measureAt, canvasWidth);
    expect(result.lines).toEqual(["GIRLS", "NAMED", "JORDAN"]);
  });

  it("never goes past three lines, even for a six-word title", () => {
    const result = coverLayout("one two three four five six", measureAt, canvasWidth);
    expect(result.lines.length).toBeGreaterThan(0);
    expect(result.lines.length).toBeLessThanOrEqual(3);
  });

  it("keeps a short two-word title to two lines or fewer", () => {
    expect(coverLayout("hi there", measureAt, canvasWidth).lines.length).toBeLessThanOrEqual(2);
  });

  it("keeps a short one-word title on one line", () => {
    expect(coverLayout("gold", measureAt, canvasWidth).lines).toEqual(["GOLD"]);
  });
});

describe("COVER_SPOT_Y", () => {
  it("has expected values", () => {
    expect(COVER_SPOT_Y.top).toBe(0.25);
    expect(COVER_SPOT_Y.middle).toBe(0.5);
    expect(COVER_SPOT_Y.low).toBe(0.68);
  });
});

describe("coverProject", () => {
  it("hides captions and removes text overlays, keeping others, without mutating original", () => {
    const original = {
      captions: { visible: true },
      overlays: [
        { kind: "text", id: "t1" },
        { kind: "watermark", id: "w1" },
      ],
    } as unknown as VideoProject;

    const result = coverProject(original);

    expect(result.captions.visible).toBe(false);
    expect(result.overlays).toHaveLength(1);
    expect(result.overlays[0].kind).toBe("watermark");

    // Original untouched
    expect(original.captions.visible).toBe(true);
    expect(original.overlays).toHaveLength(2);
  });
});

describe("COVER_STYLES", () => {
  it("lists every style once, with the default White first", () => {
    expect(COVER_STYLE_KEYS).toHaveLength(5);
    expect(COVER_STYLE_KEYS[0]).toBe("white");
    expect(DEFAULT_COVER_STYLE).toBe("white");
    expect([...COVER_STYLE_KEYS].sort()).toEqual(Object.keys(COVER_STYLES).sort());
  });

  it("keeps today's White exactly: white fill, black outline, soft shadow", () => {
    expect(COVER_STYLES.white).toEqual({
      label: "White",
      fill: "white",
      stroke: "black",
      box: null,
      shadow: true,
    });
  });

  it("gives Yellow a bright fill with the same outline and shadow", () => {
    const yellow = COVER_STYLES.yellow;
    expect(yellow.fill).toBe("#ffe600");
    expect(yellow.stroke).toBe(COVER_STYLES.white.stroke);
    expect(yellow.shadow).toBe(COVER_STYLES.white.shadow);
    expect(yellow.box).toBeNull();
  });

  it("draws each box style without an outline", () => {
    expect(COVER_STYLES["white-box"]).toMatchObject({ fill: "#111111", stroke: null, box: "white" });
    expect(COVER_STYLES["black-box"]).toMatchObject({ fill: "white", stroke: null, box: "black" });
    expect(COVER_STYLES["red-box"]).toMatchObject({ fill: "white", stroke: null, box: "#dc2626" });
  });

  it("labels every style for its button", () => {
    expect(COVER_STYLE_KEYS.map((s) => COVER_STYLES[s].label)).toEqual([
      "White",
      "Yellow",
      "White box",
      "Black box",
      "Red box",
    ]);
  });
});

describe("COVER_FONTS", () => {
  it("lists Montserrat first as the default", () => {
    expect(DEFAULT_COVER_FONT).toBe("montserrat");
    expect(COVER_FONT_KEYS).toEqual(["montserrat", "bebas", "bangers", "inter"]);
    expect(COVER_FONT_KEYS.map((f) => COVER_FONTS[f].label)).toEqual([
      "Montserrat",
      "Bebas",
      "Bangers",
      "Inter",
    ]);
  });

  it("uses a weight each bundled font really has", () => {
    expect(COVER_FONTS.montserrat).toMatchObject({ key: "montserrat", weight: 900 });
    expect(COVER_FONTS.inter).toMatchObject({ key: "inter", weight: 900 });
    expect(COVER_FONTS.bebas).toMatchObject({ key: "bebas", weight: 400 });
    expect(COVER_FONTS.bangers).toMatchObject({ key: "bangers", weight: 400 });
  });
});

describe("parseCoverStyle and parseCoverFont", () => {
  it("keeps good stored values", () => {
    expect(parseCoverStyle("yellow")).toBe("yellow");
    expect(parseCoverStyle("red-box")).toBe("red-box");
    expect(parseCoverFont("bebas")).toBe("bebas");
    expect(parseCoverFont("inter")).toBe("inter");
  });

  it("falls back to the defaults for missing, empty and bad values", () => {
    for (const bad of [null, undefined, "", "White", "orange", "toString", "__proto__"]) {
      expect(parseCoverStyle(bad)).toBe("white");
      expect(parseCoverFont(bad)).toBe("montserrat");
    }
  });
});

describe("cover style storage", () => {
  let store: Map<string, string>;

  beforeEach(() => {
    store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("remembers the chosen style and font", () => {
    saveCoverStyle("black-box");
    saveCoverFont("bebas");
    expect(loadCoverStyle()).toBe("black-box");
    expect(loadCoverFont()).toBe("bebas");
  });

  it("gives the defaults when nothing is stored", () => {
    expect(loadCoverStyle()).toBe("white");
    expect(loadCoverFont()).toBe("montserrat");
  });

  it("gives the defaults when the stored value is bad", () => {
    store.set("reelflow.cover.style", "sparkly");
    store.set("reelflow.cover.font", "comic-sans");
    expect(loadCoverStyle()).toBe("white");
    expect(loadCoverFont()).toBe("montserrat");
  });

  it("survives a localStorage that throws", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    });
    expect(loadCoverStyle()).toBe("white");
    expect(loadCoverFont()).toBe("montserrat");
    expect(() => saveCoverStyle("yellow")).not.toThrow();
    expect(() => saveCoverFont("bangers")).not.toThrow();
  });
});

describe("box layout", () => {
  const measureAt = (s: string, size: number) => s.length * size * 0.6;
  const canvasWidth = 1000;

  it("gives the plain styles no padding and today's line height", () => {
    expect(coverBoxPad("white")).toEqual({ x: 0, y: 0 });
    expect(coverBoxPad("yellow")).toEqual({ x: 0, y: 0 });
    expect(coverBoxHeight(100, "white")).toBe(0);
    expect(coverLineHeight(100, "white")).toBe(100);
    expect(coverLineHeight(100, "yellow")).toBe(100);
  });

  it("pads the boxes and keeps stacked boxes clear of each other's letters", () => {
    for (const style of COVER_STYLE_KEYS) {
      if (COVER_STYLES[style].box === null) continue;
      const pad = coverBoxPad(style);
      expect(pad.x).toBeGreaterThan(0);
      expect(pad.y).toBeGreaterThan(0);
      const boxHeight = coverBoxHeight(100, style);
      expect(boxHeight).toBeCloseTo(100 * (1 + pad.y * 2));
      // The next line starts below this box, so one box can never cover another line's letters.
      expect(coverLineHeight(100, style)).toBeGreaterThan(boxHeight);
    }
  });

  it("shrinks the text so a padded line stays inside the canvas width", () => {
    const title = "supercalifragilisticexpialidocious";
    const plain = coverLayout(title, measureAt, canvasWidth);
    const padX = coverBoxPad("red-box").x;
    const boxed = coverLayout(title, measureAt, canvasWidth, { padX });

    expect(boxed.lines).toEqual(plain.lines);
    expect(boxed.fontSize).toBeLessThan(plain.fontSize);

    const lineWidth = measureAt(boxed.lines[0], boxed.fontSize) + padX * 2 * boxed.fontSize;
    expect(lineWidth).toBeLessThanOrEqual(canvasWidth * 0.86 + 1e-9);
    expect(lineWidth).toBeLessThanOrEqual(canvasWidth);
  });

  it("leaves a short title unchanged by the padding", () => {
    const padX = coverBoxPad("black-box").x;
    expect(coverLayout("hi", measureAt, canvasWidth, { padX })).toEqual(
      coverLayout("hi", measureAt, canvasWidth),
    );
  });
});
