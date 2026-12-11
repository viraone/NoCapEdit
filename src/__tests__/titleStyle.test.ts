import { describe, it, expect } from "vitest";
import { createTextOverlay } from "@/lib/models/project";
import { applyDefaultTitleStyle, applyLook, lookOf } from "@/lib/coach/titleEdit";

describe("applyDefaultTitleStyle", () => {
  it("sets the bold title fields", () => {
    const o = createTextOverlay("title", 0, 5);
    applyDefaultTitleStyle(o);
    expect(o.fontFamily).toBe("montserrat");
    expect(o.wordFont).toBeUndefined();
    expect(o.color).toBe("#ffffff");
    expect(o.background).toBeNull();
    expect(o.wordStyle).toBe("shadow-hard-white");
    expect(o.uppercase).toBe(true);
  });

  it("applyLook removes wordStyle and uppercase and sets the white box", () => {
    const o = createTextOverlay("title", 0, 5);
    applyDefaultTitleStyle(o);
    applyLook(o, "white");
    expect(o.wordStyle).toBeUndefined();
    expect(o.uppercase).toBeUndefined();
    expect(o.color).toBe("#111111");
    expect(o.background).toBe("#ffffff");
    expect(lookOf(o)).toBe("white");
  });

  it("lookOf returns no match for an overlay with a wordStyle", () => {
    const o = createTextOverlay("title", 0, 5);
    applyDefaultTitleStyle(o);
    expect(lookOf(o)).toBeNull();
  });
});
