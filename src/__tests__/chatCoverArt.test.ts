import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { VideoProject } from "@/lib/models/project";
import {
  COVER_FONTS,
  COVER_FONT_KEYS,
  COVER_SIZE_MAX,
  COVER_SIZE_MIN,
  COVER_SPOT_Y,
  COVER_STYLES,
  COVER_STYLE_KEYS,
  DEFAULT_COVER_FONT,
  DEFAULT_COVER_STYLE,
  clampCoverPos,
  clampCoverSize,
  coverBoxHeight,
  coverBoxPad,
  coverLayout,
  coverLineHeight,
  coverProject,
  coverTimes,
  effectiveCoverPos,
  loadCoverFont,
  loadCoverStyle,
  parseCoverFont,
  parseCoverStyle,
  saveCoverFont,
  saveCoverStyle,
  snapCoverPos,
  wrapTitle,
} from "@/lib/coach/coverArt";
import { useCover } from "@/lib/coach/coverStore";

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
    expect(COVER_STYLE_KEYS).toHaveLength(43);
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

  it("keeps the old Yellow exactly", () => {
    expect(COVER_STYLES.yellow).toEqual({
      label: "Yellow",
      fill: "#ffe600",
      stroke: "black",
      box: null,
      shadow: true,
    });
  });

  it("orders the eight text styles, then the four outline styles, then the five glow styles, then the six gradient styles, then the six shadow styles, then the six 3D styles, then the eight box styles", () => {
    expect(COVER_STYLE_KEYS).toEqual([
      "white",
      "yellow",
      "cyan",
      "green",
      "orange",
      "pink",
      "red",
      "black",
      "outline-white",
      "outline-yellow",
      "outline-cyan",
      "outline-pink",
      "glow-pink",
      "glow-cyan",
      "glow-green",
      "glow-yellow",
      "glow-white",
      "grad-sunset",
      "grad-fire",
      "grad-ocean",
      "grad-gold",
      "grad-candy",
      "grad-rainbow",
      "shadow-hard-white",
      "shadow-hard-yellow",
      "shadow-hard-pink",
      "shadow-hard-blue",
      "shadow-soft",
      "shadow-long",
      "3d-red",
      "3d-yellow",
      "3d-blue",
      "3d-pink",
      "3d-green",
      "3d-black",
      "white-box",
      "black-box",
      "red-box",
      "yellow-box",
      "blue-box",
      "green-box",
      "pink-box",
      "purple-box",
    ]);
    expect(COVER_STYLE_KEYS.slice(0, 35).every((s) => COVER_STYLES[s].box === null)).toBe(true);
    expect(COVER_STYLE_KEYS.slice(35).every((s) => COVER_STYLES[s].box !== null)).toBe(true);
  });

  it("gives each new text style its exact colours", () => {
    expect(COVER_STYLES.cyan).toMatchObject({ fill: "#22d3ee", stroke: "black", box: null });
    expect(COVER_STYLES.green).toMatchObject({ fill: "#4ade80", stroke: "black", box: null });
    expect(COVER_STYLES.orange).toMatchObject({ fill: "#fb923c", stroke: "black", box: null });
    expect(COVER_STYLES.pink).toMatchObject({ fill: "#f472b6", stroke: "black", box: null });
    expect(COVER_STYLES.red).toMatchObject({ fill: "#ef4444", stroke: "white", box: null });
    expect(COVER_STYLES.black).toMatchObject({ fill: "#111111", stroke: "white", box: null });
  });

  it("gives each new box style its exact colours", () => {
    expect(COVER_STYLES["yellow-box"]).toMatchObject({ fill: "#111111", box: "#ffe600", stroke: null });
    expect(COVER_STYLES["blue-box"]).toMatchObject({ fill: "white", box: "#2563eb", stroke: null });
    expect(COVER_STYLES["green-box"]).toMatchObject({ fill: "white", box: "#16a34a", stroke: null });
    expect(COVER_STYLES["pink-box"]).toMatchObject({ fill: "white", box: "#db2777", stroke: null });
    expect(COVER_STYLES["purple-box"]).toMatchObject({ fill: "white", box: "#7c3aed", stroke: null });
  });

  it("draws each box style without an outline", () => {
    expect(COVER_STYLES["white-box"]).toMatchObject({ fill: "#111111", stroke: null, box: "white" });
    expect(COVER_STYLES["black-box"]).toMatchObject({ fill: "white", stroke: null, box: "black" });
    expect(COVER_STYLES["red-box"]).toMatchObject({ fill: "white", stroke: null, box: "#dc2626" });
  });

  it("keeps the soft shadow on every style except the glow, shadow and 3D styles", () => {
    for (const key of COVER_STYLE_KEYS) {
      const def = COVER_STYLES[key];
      if (key.startsWith("glow-") || key.startsWith("shadow-") || key.startsWith("3d-")) expect(def.shadow).toBe(false);
      else expect(def.shadow).toBe(true);
    }
  });

  it("gives every style a different look", () => {
    const looks = COVER_STYLE_KEYS.map((s) => {
      const def = COVER_STYLES[s];
      return `${def.fill}|${def.stroke}|${def.box}|${def.glow ?? ""}|${def.gradient?.join(",") ?? ""}|${def.hollow ?? false}|${def.dropFx ? `${def.dropFx.color},${def.dropFx.dx},${def.dropFx.dy},${def.dropFx.blur}` : ""}|${def.extrude ? `${def.extrude.color},${def.extrude.depth}` : ""}`;
    });
    expect(new Set(looks).size).toBe(COVER_STYLE_KEYS.length);
  });

  it("gives every key in COVER_STYLE_KEYS a definition", () => {
    for (const key of COVER_STYLE_KEYS) {
      expect(COVER_STYLES[key]).toBeDefined();
    }
  });

  it("gives the outline styles hollow true, transparent fill and a stroke", () => {
    for (const key of ["outline-white", "outline-yellow", "outline-cyan", "outline-pink"] as const) {
      const def = COVER_STYLES[key];
      expect(def.hollow).toBe(true);
      expect(def.fill).toBe("transparent");
      expect(def.stroke).not.toBeNull();
      expect(def.box).toBeNull();
    }
  });

  it("gives the glow styles a glow colour and shadow false", () => {
    for (const key of ["glow-pink", "glow-cyan", "glow-green", "glow-yellow", "glow-white"] as const) {
      const def = COVER_STYLES[key];
      expect(def.glow).toBeDefined();
      expect(def.shadow).toBe(false);
      expect(def.stroke).toBe("rgba(0,0,0,0.55)");
      expect(def.box).toBeNull();
    }
  });

  it("gives the gradient styles at least 2 stops and a black stroke", () => {
    for (const key of ["grad-sunset", "grad-fire", "grad-ocean", "grad-gold", "grad-candy", "grad-rainbow"] as const) {
      const def = COVER_STYLES[key];
      expect(def.gradient).toBeDefined();
      expect(def.gradient!.length).toBeGreaterThanOrEqual(2);
      expect(def.stroke).toBe("black");
      expect(def.box).toBeNull();
    }
  });

  it("gives every shadow style dropFx and no extrude", () => {
    for (const key of ["shadow-hard-white", "shadow-hard-yellow", "shadow-hard-pink", "shadow-hard-blue", "shadow-soft", "shadow-long"] as const) {
      const def = COVER_STYLES[key];
      expect(def.dropFx).toBeDefined();
      expect(def.extrude).toBeUndefined();
      expect(def.stroke).toBe("black");
      expect(def.box).toBeNull();
      expect(def.shadow).toBe(false);
    }
  });

  it("gives every 3D style extrude with depth > 0 and no dropFx", () => {
    for (const key of ["3d-red", "3d-yellow", "3d-blue", "3d-pink", "3d-green", "3d-black"] as const) {
      const def = COVER_STYLES[key];
      expect(def.extrude).toBeDefined();
      expect(def.extrude!.depth).toBeGreaterThan(0);
      expect(def.dropFx).toBeUndefined();
      expect(def.stroke).toBe("black");
      expect(def.box).toBeNull();
      expect(def.shadow).toBe(false);
    }
  });

  it("gives no other style dropFx or extrude", () => {
    for (const key of COVER_STYLE_KEYS) {
      const def = COVER_STYLES[key];
      if (key.startsWith("shadow-") || key.startsWith("3d-")) continue;
      expect(def.dropFx).toBeUndefined();
      expect(def.extrude).toBeUndefined();
    }
  });

  it("never lets a box style draw its letters in the box colour", () => {
    for (const key of COVER_STYLE_KEYS) {
      const def = COVER_STYLES[key];
      if (def.box === null) continue;
      expect(def.fill).not.toBe(def.box);
    }
  });

  it("never lets a text style draw its outline in the fill colour", () => {
    for (const key of COVER_STYLE_KEYS) {
      const def = COVER_STYLES[key];
      if (def.box !== null) continue;
      expect(def.fill).not.toBe(def.stroke);
    }
  });

  it("labels every style for its button", () => {
    expect(COVER_STYLE_KEYS.map((s) => COVER_STYLES[s].label)).toEqual([
      "White",
      "Yellow",
      "Cyan",
      "Green",
      "Orange",
      "Pink",
      "Red",
      "Black",
      "Outline white",
      "Outline yellow",
      "Outline cyan",
      "Outline pink",
      "Glow pink",
      "Glow cyan",
      "Glow green",
      "Glow yellow",
      "Glow white",
      "Sunset",
      "Fire",
      "Ocean",
      "Gold",
      "Candy",
      "Rainbow",
      "Shadow white",
      "Shadow yellow",
      "Shadow pink",
      "Shadow blue",
      "Soft shadow",
      "Long shadow",
      "3D red",
      "3D yellow",
      "3D blue",
      "3D pink",
      "3D green",
      "3D black",
      "White box",
      "Black box",
      "Red box",
      "Yellow box",
      "Blue box",
      "Green box",
      "Pink box",
      "Purple box",
    ]);
  });
});

describe("COVER_FONTS", () => {
  it("lists Montserrat first as the default, then the other thirteen", () => {
    expect(DEFAULT_COVER_FONT).toBe("montserrat");
    expect(COVER_FONT_KEYS).toEqual([
      "montserrat",
      "anton",
      "oswald",
      "archivo",
      "spartan",
      "poppins",
      "bebas",
      "bangers",
      "luckiest",
      "inter",
      "grotesk",
      "playfair",
      "marker",
      "courier",
    ]);
    expect(COVER_FONT_KEYS.map((f) => COVER_FONTS[f].label)).toEqual([
      "Montserrat",
      "Anton",
      "Oswald",
      "Archivo Black",
      "League Spartan",
      "Poppins",
      "Bebas",
      "Bangers",
      "Luckiest Guy",
      "Inter",
      "Grotesk",
      "Playfair",
      "Marker",
      "Courier",
    ]);
  });

  it("lists each font once", () => {
    expect(COVER_FONT_KEYS).toHaveLength(14);
    expect([...COVER_FONT_KEYS].sort()).toEqual(Object.keys(COVER_FONTS).sort());
  });

  it("uses a weight each bundled font really has", () => {
    expect(COVER_FONTS.montserrat).toMatchObject({ key: "montserrat", weight: 900 });
    expect(COVER_FONTS.inter).toMatchObject({ key: "inter", weight: 900 });
    expect(COVER_FONTS.bebas).toMatchObject({ key: "bebas", weight: 400 });
    expect(COVER_FONTS.bangers).toMatchObject({ key: "bangers", weight: 400 });
    expect(COVER_FONTS.marker).toMatchObject({ key: "marker", weight: 400 });
    expect(COVER_FONTS.playfair).toMatchObject({ key: "playfair", weight: 900 });
    expect(COVER_FONTS.grotesk).toMatchObject({ key: "grotesk", weight: 700 });
    expect(COVER_FONTS.courier).toMatchObject({ key: "courier", weight: 700 });
    expect(COVER_FONTS.anton).toMatchObject({ weight: 400 });
    expect(COVER_FONTS.oswald).toMatchObject({ weight: 700 });
    expect(COVER_FONTS.archivo).toMatchObject({ weight: 400 });
    expect(COVER_FONTS.spartan).toMatchObject({ weight: 900 });
    expect(COVER_FONTS.poppins).toMatchObject({ weight: 900 });
    expect(COVER_FONTS.luckiest).toMatchObject({ weight: 400 });
  });

  it("keeps the six new fonts out of the editor's font list", () => {
    for (const font of ["anton", "oswald", "archivo", "spartan", "poppins", "luckiest"] as const) {
      expect(COVER_FONTS[font].key).toBeUndefined();
    }
  });
});

describe("parseCoverStyle and parseCoverFont", () => {
  it("keeps every good stored value", () => {
    for (const style of COVER_STYLE_KEYS) expect(parseCoverStyle(style)).toBe(style);
    for (const font of COVER_FONT_KEYS) expect(parseCoverFont(font)).toBe(font);
  });

  it("still loads choices saved before the new options", () => {
    expect(parseCoverStyle("yellow")).toBe("yellow");
    expect(parseCoverStyle("red-box")).toBe("red-box");
    expect(parseCoverFont("bebas")).toBe("bebas");
    expect(parseCoverFont("inter")).toBe("inter");
  });

  it("accepts a font added for the cover tool", () => {
    expect(parseCoverFont("archivo")).toBe("archivo");
    expect(parseCoverFont("luckiest")).toBe("luckiest");
  });

  it("falls back to the defaults for missing, empty and bad values", () => {
    for (const bad of [null, undefined, "", "White", "teal", "toString", "__proto__", "glow"]) {
      expect(parseCoverStyle(bad)).toBe("white");
      expect(parseCoverFont(bad)).toBe("montserrat");
    }
  });

  it("accepts the new style keys", () => {
    expect(parseCoverStyle("glow-pink")).toBe("glow-pink");
    expect(parseCoverStyle("grad-rainbow")).toBe("grad-rainbow");
    expect(parseCoverStyle("outline-cyan")).toBe("outline-cyan");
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

  it("remembers a font added for the cover tool", () => {
    saveCoverFont("spartan");
    expect(loadCoverFont()).toBe("spartan");
  });

  it("remembers every new style and font", () => {
    for (const style of COVER_STYLE_KEYS) {
      saveCoverStyle(style);
      expect(loadCoverStyle()).toBe(style);
    }
    for (const font of COVER_FONT_KEYS) {
      saveCoverFont(font);
      expect(loadCoverFont()).toBe(font);
    }
  });

  it("still loads a style and font saved before the new options", () => {
    store.set("reelflow.cover.style", "yellow");
    store.set("reelflow.cover.font", "bebas");
    expect(loadCoverStyle()).toBe("yellow");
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

describe("effectiveCoverPos", () => {
  it("returns the preset when pos is null", () => {
    expect(effectiveCoverPos("top", null)).toEqual({ x: 0.5, y: 0.25 });
    expect(effectiveCoverPos("middle", null)).toEqual({ x: 0.5, y: 0.5 });
    expect(effectiveCoverPos("low", null)).toEqual({ x: 0.5, y: 0.68 });
  });

  it("returns pos when given", () => {
    expect(effectiveCoverPos("top", { x: 0.3, y: 0.7 })).toEqual({ x: 0.3, y: 0.7 });
  });
});

describe("clampCoverPos", () => {
  const canvas = { width: 1000, height: 2000 };
  const block = { width: 400, height: 300 };

  it("clamps a pos near the top-left corner", () => {
    expect(clampCoverPos({ x: 0.05, y: 0.01 }, block, canvas)).toEqual({ x: 0.22, y: 0.085 });
  });

  it("clamps a pos near the bottom-right corner", () => {
    expect(clampCoverPos({ x: 0.99, y: 0.99 }, block, canvas)).toEqual({ x: 0.78, y: 0.915 });
  });

  it("leaves a pos already inside unchanged", () => {
    expect(clampCoverPos({ x: 0.5, y: 0.5 }, block, canvas)).toEqual({ x: 0.5, y: 0.5 });
  });

  it("centres on x when the block is wider than the room", () => {
    const wideBlock = { width: 1200, height: 300 };
    expect(clampCoverPos({ x: 0.1, y: 0.5 }, wideBlock, canvas)).toEqual({ x: 0.5, y: 0.5 });
  });
});

describe("snapCoverPos", () => {
  it("snaps x to 0.5 when within 0.02", () => {
    expect(snapCoverPos({ x: 0.51, y: 0.3 })).toEqual({ x: 0.5, y: 0.3 });
  });

  it("clamps y to 1 when out of range", () => {
    expect(snapCoverPos({ x: 0.53, y: 1.4 })).toEqual({ x: 0.53, y: 1 });
  });

  it("clamps x to 0 when negative", () => {
    expect(snapCoverPos({ x: -0.1, y: 0.5 })).toEqual({ x: 0, y: 0.5 });
  });
});

describe("coverStore pos", () => {
  beforeEach(() => {
    useCover.setState({ pos: null, spot: "low", style: "white", font: "montserrat", size: 1 });
  });

  it("setPos then setSpot('top') leaves pos null", () => {
    useCover.getState().setPos({ x: 0.3, y: 0.7 });
    expect(useCover.getState().pos).toEqual({ x: 0.3, y: 0.7 });
    useCover.getState().setSpot("top");
    expect(useCover.getState().pos).toBeNull();
    expect(useCover.getState().spot).toBe("top");
  });

  it("setPos stores the object", () => {
    useCover.getState().setPos({ x: 0.4, y: 0.6 });
    expect(useCover.getState().pos).toEqual({ x: 0.4, y: 0.6 });
  });

  it("after setPos, style and font are unchanged", () => {
    useCover.getState().setStyle("yellow");
    useCover.getState().setFont("bebas");
    useCover.getState().setPos({ x: 0.2, y: 0.8 });
    expect(useCover.getState().style).toBe("yellow");
    expect(useCover.getState().font).toBe("bebas");
  });
});

describe("clampCoverSize", () => {
  it("returns 1 for NaN or non-finite input", () => {
    expect(clampCoverSize(NaN)).toBe(1);
    expect(clampCoverSize(Infinity)).toBe(1);
    expect(clampCoverSize(-Infinity)).toBe(1);
  });

  it("clamps to the min and max", () => {
    expect(clampCoverSize(0.1)).toBe(0.4);
    expect(clampCoverSize(1.6)).toBe(1);
  });

  it("rounds to 2 decimals", () => {
    expect(clampCoverSize(0.456)).toBe(0.46);
  });

  it("leaves a valid value unchanged", () => {
    expect(clampCoverSize(0.7)).toBe(0.7);
  });
});

describe("COVER_SIZE constants", () => {
  it("has expected min and max", () => {
    expect(COVER_SIZE_MIN).toBe(0.4);
    expect(COVER_SIZE_MAX).toBe(1);
  });
});

describe("coverStore size", () => {
  beforeEach(() => {
    useCover.setState({ pos: null, spot: "low", style: "white", font: "montserrat", size: 1 });
  });

  it("initial size is 1", () => {
    expect(useCover.getState().size).toBe(1);
  });

  it("setSize(0.1) stores 0.4", () => {
    useCover.getState().setSize(0.1);
    expect(useCover.getState().size).toBe(0.4);
  });

  it("setSize(0.7) stores 0.7", () => {
    useCover.getState().setSize(0.7);
    expect(useCover.getState().size).toBe(0.7);
  });

  it("setSpot and setPos leave size alone", () => {
    useCover.getState().setSize(0.7);
    useCover.getState().setSpot("top");
    expect(useCover.getState().size).toBe(0.7);
    useCover.getState().setPos({ x: 0.3, y: 0.3 });
    expect(useCover.getState().size).toBe(0.7);
  });
});
