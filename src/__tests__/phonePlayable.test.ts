import { describe, expect, it } from "vitest";
import { opensAsVideo } from "@/lib/phone/playable";

type FakeEl = {
  preload: string;
  muted: boolean;
  videoWidth: number;
  src: string;
  onloadedmetadata: (() => void) | null;
  onerror: (() => void) | null;
  removeAttribute: (name: string) => void;
  load: () => void;
};

function fakeElement(width: number, fire: "metadata" | "error" | "none"): FakeEl {
  const el: FakeEl = {
    preload: "",
    muted: false,
    videoWidth: width,
    src: "",
    onloadedmetadata: null,
    onerror: null,
    removeAttribute: () => undefined,
    load: () => undefined,
  };
  Object.defineProperty(el, "src", {
    get: () => "",
    set: () => {
      queueMicrotask(() => {
        if (fire === "metadata") el.onloadedmetadata?.();
        else if (fire === "error") el.onerror?.();
      });
    },
  });
  return el;
}

const blob = () => new Blob(["x"], { type: "video/mp4" });

describe("opensAsVideo", () => {
  it("resolves true when metadata loads with a positive width", async () => {
    const el = fakeElement(640, "metadata");
    await expect(opensAsVideo(blob(), () => el as unknown as HTMLVideoElement)).resolves.toBe(true);
  });

  it("resolves false when metadata loads with a width of 0", async () => {
    const el = fakeElement(0, "metadata");
    await expect(opensAsVideo(blob(), () => el as unknown as HTMLVideoElement)).resolves.toBe(false);
  });

  it("resolves false when the element errors", async () => {
    const el = fakeElement(640, "error");
    await expect(opensAsVideo(blob(), () => el as unknown as HTMLVideoElement)).resolves.toBe(false);
  });

  it("resolves false when neither event fires before the timeout", async () => {
    const el = fakeElement(640, "none");
    await expect(opensAsVideo(blob(), () => el as unknown as HTMLVideoElement, 10)).resolves.toBe(false);
  });
});
