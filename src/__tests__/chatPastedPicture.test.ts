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
  it("put replaces the waiting picture and leaves sent null", () => {
    usePastedPicture.getState().forget();
    const png = new File(["x"], "shot.png", { type: "image/png" });
    const other = new File(["y"], "other.png", { type: "image/png" });
    usePastedPicture.getState().put(png);
    expect(usePastedPicture.getState().file).toBe(png);
    expect(usePastedPicture.getState().sent).toBeNull();
    usePastedPicture.getState().put(other);
    expect(usePastedPicture.getState().file).toBe(other);
    expect(usePastedPicture.getState().sent).toBeNull();
  });

  it("sendWith returns the pasted picture and sets sent", () => {
    usePastedPicture.getState().forget();
    const png = new File(["x"], "shot.png", { type: "image/png" });
    usePastedPicture.getState().put(png);
    expect(usePastedPicture.getState().sendWith("p1")).toBe(png);
    expect(usePastedPicture.getState().file).toBeNull();
    expect(usePastedPicture.getState().sent).toEqual({ file: png, projectId: "p1" });
  });

  it("sendWith returns the same picture on follow-up", () => {
    usePastedPicture.getState().forget();
    const png = new File(["x"], "shot.png", { type: "image/png" });
    usePastedPicture.getState().put(png);
    usePastedPicture.getState().sendWith("p1");
    expect(usePastedPicture.getState().sendWith("p1")).toBe(png);
  });

  it("a new paste replaces the sent picture", () => {
    usePastedPicture.getState().forget();
    const png = new File(["x"], "shot.png", { type: "image/png" });
    const other = new File(["y"], "other.png", { type: "image/png" });
    usePastedPicture.getState().put(png);
    usePastedPicture.getState().sendWith("p1");
    usePastedPicture.getState().put(other);
    expect(usePastedPicture.getState().sendWith("p1")).toBe(other);
    expect(usePastedPicture.getState().sent?.file).toBe(other);
  });

  it("sendWith for another project clears sent and returns null", () => {
    usePastedPicture.getState().forget();
    const png = new File(["x"], "shot.png", { type: "image/png" });
    usePastedPicture.getState().put(png);
    usePastedPicture.getState().sendWith("p1");
    expect(usePastedPicture.getState().sendWith("p2")).toBeNull();
    expect(usePastedPicture.getState().sent).toBeNull();
  });

  it("sendWith with nothing pasted returns null", () => {
    usePastedPicture.getState().forget();
    expect(usePastedPicture.getState().sendWith("p1")).toBeNull();
  });

  it("clear removes waiting but keeps sent", () => {
    usePastedPicture.getState().forget();
    const png = new File(["x"], "shot.png", { type: "image/png" });
    const other = new File(["y"], "other.png", { type: "image/png" });
    usePastedPicture.getState().put(png);
    usePastedPicture.getState().sendWith("p1");
    usePastedPicture.getState().put(other);
    usePastedPicture.getState().clear();
    expect(usePastedPicture.getState().file).toBeNull();
    expect(usePastedPicture.getState().sent?.file).toBe(png);
  });

  it("take returns waiting or sent and empties both", () => {
    usePastedPicture.getState().forget();
    const png = new File(["x"], "shot.png", { type: "image/png" });
    const other = new File(["y"], "other.png", { type: "image/png" });
    usePastedPicture.getState().put(png);
    usePastedPicture.getState().sendWith("p1");
    usePastedPicture.getState().put(other);
    expect(usePastedPicture.getState().take()).toBe(other);
    expect(usePastedPicture.getState().file).toBeNull();
    expect(usePastedPicture.getState().sent).toBeNull();

    usePastedPicture.getState().put(png);
    usePastedPicture.getState().sendWith("p1");
    expect(usePastedPicture.getState().take("p1")).toBe(png);
    expect(usePastedPicture.getState().file).toBeNull();
    expect(usePastedPicture.getState().sent).toBeNull();

    expect(usePastedPicture.getState().take()).toBeNull();
  });

  it("take never hands over a picture sent in another project", () => {
    usePastedPicture.getState().forget();
    const png = new File(["x"], "shot.png", { type: "image/png" });
    usePastedPicture.getState().put(png);
    usePastedPicture.getState().sendWith("p1");
    expect(usePastedPicture.getState().take("p2")).toBeNull();
    expect(usePastedPicture.getState().sent).toBeNull();
  });

  it("forget empties both", () => {
    usePastedPicture.getState().forget();
    const png = new File(["x"], "shot.png", { type: "image/png" });
    usePastedPicture.getState().put(png);
    usePastedPicture.getState().sendWith("p1");
    usePastedPicture.getState().forget();
    expect(usePastedPicture.getState().file).toBeNull();
    expect(usePastedPicture.getState().sent).toBeNull();
  });
});

describe("pastedFacts", () => {
  it("returns empty string when nothing is waiting", () => {
    expect(pastedFacts(false)).toBe("");
  });

  it("mentions the pasted picture and add_picture when waiting", () => {
    const facts = pastedFacts(true);
    expect(facts).toContain("PICTURE:");
    expect(facts).toContain("Look at it");
    expect(facts).toContain("add_picture");
  });
});
