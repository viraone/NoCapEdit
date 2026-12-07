import { describe, it, expect } from "vitest";
import { previewSpots } from "@/lib/schedule/storyPreview";

describe("previewSpots", () => {
  it("returns empty array when everything is empty", () => {
    expect(
      previewSpots({
        linkUrl: "",
        linkLabel: "",
        linkAt: "top",
        overlay: "",
        overlayAt: "top",
      })
    ).toEqual([]);
  });

  it("returns link spot with derived text when label is empty", () => {
    expect(
      previewSpots({
        linkUrl: "https://www.example.com/tickets",
        linkLabel: "",
        linkAt: "bottom",
        overlay: "",
        overlayAt: "top",
      })
    ).toEqual([{ kind: "link", text: "EXAMPLE.COM", x: 0.5, y: 0.79 }]);
  });

  it("uses linkLabel when provided", () => {
    expect(
      previewSpots({
        linkUrl: "https://example.com",
        linkLabel: "Tickets",
        linkAt: "top",
        overlay: "",
        overlayAt: "top",
      })
    ).toEqual([{ kind: "link", text: "Tickets", x: 0.5, y: 0.184 }]);
  });

  it("lowers link y when overlay text exists and overlayAt equals linkAt", () => {
    const result = previewSpots({
      linkUrl: "https://www.example.com/tickets",
      linkLabel: "",
      linkAt: "bottom",
      overlay: "Hi",
      overlayAt: "bottom",
    });
    expect(result).toEqual([
      { kind: "link", text: "EXAMPLE.COM", x: 0.5, y: 0.884 },
      { kind: "text", text: "Hi", x: 0.5, y: 0.79 },
    ]);
  });

  it("does not lower link y when overlayAt differs from linkAt", () => {
    const result = previewSpots({
      linkUrl: "https://example.com",
      linkLabel: "Go",
      linkAt: "top",
      overlay: "Hi",
      overlayAt: "bottom",
    });
    expect(result).toEqual([
      { kind: "link", text: "Go", x: 0.5, y: 0.184 },
      { kind: "text", text: "Hi", x: 0.5, y: 0.79 },
    ]);
  });

  it("returns text spot only when overlay is non-empty", () => {
    expect(
      previewSpots({
        linkUrl: "",
        linkLabel: "",
        linkAt: "top",
        overlay: "Hello",
        overlayAt: "middle",
      })
    ).toEqual([{ kind: "text", text: "Hello", x: 0.5, y: 0.506 }]);
  });

  it("handles top slot for link", () => {
    expect(
      previewSpots({
        linkUrl: "https://example.com",
        linkLabel: "L",
        linkAt: "top",
        overlay: "",
        overlayAt: "top",
      })
    ).toEqual([{ kind: "link", text: "L", x: 0.5, y: 0.184 }]);
  });

  it("handles middle slot for link", () => {
    expect(
      previewSpots({
        linkUrl: "https://example.com",
        linkLabel: "L",
        linkAt: "middle",
        overlay: "",
        overlayAt: "top",
      })
    ).toEqual([{ kind: "link", text: "L", x: 0.5, y: 0.506 }]);
  });

  it("handles bottom slot for link", () => {
    expect(
      previewSpots({
        linkUrl: "https://example.com",
        linkLabel: "L",
        linkAt: "bottom",
        overlay: "",
        overlayAt: "top",
      })
    ).toEqual([{ kind: "link", text: "L", x: 0.5, y: 0.79 }]);
  });

  it("handles top slot for text", () => {
    expect(
      previewSpots({
        linkUrl: "",
        linkLabel: "",
        linkAt: "top",
        overlay: "T",
        overlayAt: "top",
      })
    ).toEqual([{ kind: "text", text: "T", x: 0.5, y: 0.184 }]);
  });

  it("handles middle slot for text", () => {
    expect(
      previewSpots({
        linkUrl: "",
        linkLabel: "",
        linkAt: "top",
        overlay: "T",
        overlayAt: "middle",
      })
    ).toEqual([{ kind: "text", text: "T", x: 0.5, y: 0.506 }]);
  });

  it("handles bottom slot for text", () => {
    expect(
      previewSpots({
        linkUrl: "",
        linkLabel: "",
        linkAt: "top",
        overlay: "T",
        overlayAt: "bottom",
      })
    ).toEqual([{ kind: "text", text: "T", x: 0.5, y: 0.79 }]);
  });

  it("lowers link for top slot when overlay matches", () => {
    expect(
      previewSpots({
        linkUrl: "https://example.com",
        linkLabel: "L",
        linkAt: "top",
        overlay: "O",
        overlayAt: "top",
      })
    ).toEqual([
      { kind: "link", text: "L", x: 0.5, y: 0.278 },
      { kind: "text", text: "O", x: 0.5, y: 0.184 },
    ]);
  });

  it("lowers link for middle slot when overlay matches", () => {
    expect(
      previewSpots({
        linkUrl: "https://example.com",
        linkLabel: "L",
        linkAt: "middle",
        overlay: "O",
        overlayAt: "middle",
      })
    ).toEqual([
      { kind: "link", text: "L", x: 0.5, y: 0.601 },
      { kind: "text", text: "O", x: 0.5, y: 0.506 },
    ]);
  });

  it("strips http:// and www. from derived label", () => {
    expect(
      previewSpots({
        linkUrl: "http://www.foo.com/bar",
        linkLabel: "",
        linkAt: "top",
        overlay: "",
        overlayAt: "top",
      })
    ).toEqual([{ kind: "link", text: "FOO.COM", x: 0.5, y: 0.184 }]);
  });

  it("strips https:// from derived label", () => {
    expect(
      previewSpots({
        linkUrl: "https://bar.com/path",
        linkLabel: "",
        linkAt: "top",
        overlay: "",
        overlayAt: "top",
      })
    ).toEqual([{ kind: "link", text: "BAR.COM", x: 0.5, y: 0.184 }]);
  });

  it("linkPos moves only the link spot", () => {
    const result = previewSpots({
      linkUrl: "https://example.com",
      linkLabel: "L",
      linkAt: "top",
      overlay: "O",
      overlayAt: "top",
      linkPos: { x: 0.3, y: 0.4 },
    });
    expect(result).toEqual([
      { kind: "link", text: "L", x: 0.3, y: 0.4 },
      { kind: "text", text: "O", x: 0.5, y: 0.184 },
    ]);
  });

  it("linkPos ignores the nudge", () => {
    const result = previewSpots({
      linkUrl: "https://example.com",
      linkLabel: "L",
      linkAt: "top",
      overlay: "O",
      overlayAt: "top",
      linkPos: { x: 0.3, y: 0.4 },
    });
    expect(result[0].y).toBe(0.4);
  });

  it("linkPos null behaves like no linkPos", () => {
    const result = previewSpots({
      linkUrl: "https://example.com",
      linkLabel: "L",
      linkAt: "top",
      overlay: "",
      overlayAt: "top",
      linkPos: null,
    });
    expect(result).toEqual([{ kind: "link", text: "L", x: 0.5, y: 0.184 }]);
  });
});
