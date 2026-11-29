import { describe, it, expect } from "vitest";
import { titleStyle, TITLE_STYLES } from "@/lib/recap/titleStyles";

describe("titleStyle", () => {
  it("returns the style with the given id", () => {
    const style = titleStyle("neon");
    expect(style.id).toBe("neon");
    expect(style.name).toBe("Hot pink");
    expect(style.fontFamily).toBe("montserrat");
    expect(style.color).toBe("#ffffff");
    expect(style.background).toBe("#d6246e");
    expect(style.fontSize).toBe(0.048);
    expect(style.animation).toBe("pop");
  });

  it("falls back to the first style for unknown ids", () => {
    const style = titleStyle("unknown");
    expect(style).toBe(TITLE_STYLES[0]);
    expect(style.id).toBe("marquee");
  });
});
