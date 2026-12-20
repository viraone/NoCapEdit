import { describe, expect, it } from "vitest";
import {
  imageFromPaste,
  pastedFacts,
  usePastedPicture,
} from "@/lib/chat/pastedPicture";

describe("imageFromPaste", () => {
  it("returns null for null, undefined and empty data", () => {
    expect(imageFromPaste(null)).toBeNull();
    expect(imageFromPaste(undefined)).toBeNull();
    expect(imageFromPaste({})).toBeNull();
  });

  it("returns the first image file from files", () => {
    const text = new File(["t"], "note.txt", { type: "text/plain" });
    const png = new File(["x"], "shot.png", { type: "image/png" });
    const result = imageFromPaste({ files: [text, png] });
    expect(result).toBe(png);
  });

  it("falls back to items when files is empty", () => {
    const png = new File(["x"], "shot.png", { type: "image/png" });
    const result = imageFromPaste({
      files: [],
      items: [
        { kind: "string", type: "text/plain", getAsFile: () => null },
        { kind: "file", type: "image/png", getAsFile: () => png },
      ],
    });
    expect(result).toBe(png);
  });

  it("returns null when items hold only a video file", () => {
    const result = imageFromPaste({
      items: [
        {
          kind: "file",
          type: "video/mp4",
          getAsFile: () => new File(["v"], "v.mp4", { type: "video/mp4" }),
        },
      ],
    });
    expect(result).toBeNull();
  });

  it("returns null when an image item's getAsFile returns null", () => {
    const result = imageFromPaste({
      items: [
        { kind: "file", type: "image/png", getAsFile: () => null },
      ],
    });
    expect(result).toBeNull();
  });
});

describe("usePastedPicture", () => {
  it("put replaces the waiting picture", () => {
    usePastedPicture.getState().clear();
    const png = new File(["x"], "shot.png", { type: "image/png" });
    const other = new File(["y"], "other.png", { type: "image/png" });
    usePastedPicture.getState().put(png);
    expect(usePastedPicture.getState().file).toBe(png);
    usePastedPicture.getState().put(other);
    expect(usePastedPicture.getState().file).toBe(other);
  });

  it("take returns the waiting picture and forgets it", () => {
    usePastedPicture.getState().clear();
    const other = new File(["y"], "other.png", { type: "image/png" });
    usePastedPicture.getState().put(other);
    expect(usePastedPicture.getState().take()).toBe(other);
    expect(usePastedPicture.getState().file).toBeNull();
    expect(usePastedPicture.getState().take()).toBeNull();
  });

  it("clear empties the store", () => {
    usePastedPicture.getState().clear();
    const png = new File(["x"], "shot.png", { type: "image/png" });
    usePastedPicture.getState().put(png);
    usePastedPicture.getState().clear();
    expect(usePastedPicture.getState().file).toBeNull();
  });
});

describe("pastedFacts", () => {
  it("returns empty string when nothing is waiting", () => {
    expect(pastedFacts(false)).toBe("");
  });

  it("mentions the pasted picture and add_picture when waiting", () => {
    const facts = pastedFacts(true);
    expect(facts).toContain("PASTED PICTURE");
    expect(facts).toContain("add_picture");
  });
});
