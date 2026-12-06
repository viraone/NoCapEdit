import { describe, expect, it, vi } from "vitest";
import {
  LINK_MIN_BYTES,
  canLinkFiles,
  shouldLinkFile,
  readHandle,
  reconnectHandle,
  sameFileAs,
  type HandleLike,
} from "@/lib/storage/assetHandle";

describe("canLinkFiles", () => {
  it("returns false for undefined", () => {
    expect(canLinkFiles(undefined)).toBe(false);
  });

  it("returns false for empty object", () => {
    expect(canLinkFiles({})).toBe(false);
  });

  it("returns true when showOpenFilePicker is a function", () => {
    expect(canLinkFiles({ showOpenFilePicker: () => {} })).toBe(true);
  });
});

describe("shouldLinkFile", () => {
  it("returns false for 499 MiB with support", () => {
    expect(shouldLinkFile(499 * 1024 * 1024, true)).toBe(false);
  });

  it("returns true for exactly LINK_MIN_BYTES with support", () => {
    expect(shouldLinkFile(LINK_MIN_BYTES, true)).toBe(true);
  });

  it("returns false for 4 GiB without support", () => {
    expect(shouldLinkFile(4 * 1024 * 1024 * 1024, false)).toBe(false);
  });
});

describe("readHandle", () => {
  it("returns the file when permission is granted and getFile succeeds", async () => {
    const file = new File(["x"], "clip.mp4");
    const handle: HandleLike = {
      name: "clip.mp4",
      getFile: async () => file,
      queryPermission: async () => "granted",
    };
    const result = await readHandle(handle);
    expect(result).toEqual({ file });
    expect((result as { file: File }).file).toBe(file);
  });

  it("returns offline permission when queryPermission is prompt and getFile is never called", async () => {
    const getFile = vi.fn(async () => new File(["x"], "clip.mp4"));
    const handle: HandleLike = {
      name: "clip.mp4",
      getFile,
      queryPermission: async () => "prompt",
    };
    const result = await readHandle(handle);
    expect(result).toEqual({ offline: "permission" });
    expect(getFile).not.toHaveBeenCalled();
  });

  it("returns offline missing when getFile rejects with NotFoundError", async () => {
    const err = new Error("not found");
    err.name = "NotFoundError";
    const handle: HandleLike = {
      name: "clip.mp4",
      getFile: async () => {
        throw err;
      },
      queryPermission: async () => "granted",
    };
    const result = await readHandle(handle);
    expect(result).toEqual({ offline: "missing" });
  });

  it("returns offline permission when getFile rejects with NotAllowedError", async () => {
    const err = new Error("not allowed");
    err.name = "NotAllowedError";
    const handle: HandleLike = {
      name: "clip.mp4",
      getFile: async () => {
        throw err;
      },
      queryPermission: async () => "granted",
    };
    const result = await readHandle(handle);
    expect(result).toEqual({ offline: "permission" });
  });

  it("returns the file when handle has no queryPermission and getFile succeeds", async () => {
    const file = new File(["x"], "clip.mp4");
    const handle: HandleLike = {
      name: "clip.mp4",
      getFile: async () => file,
    };
    const result = await readHandle(handle);
    expect(result).toEqual({ file });
  });
});

describe("reconnectHandle", () => {
  it("returns the file when queryPermission is prompt and requestPermission is granted", async () => {
    const file = new File(["x"], "clip.mp4");
    const handle: HandleLike = {
      name: "clip.mp4",
      getFile: async () => file,
      queryPermission: async () => "prompt",
      requestPermission: async () => "granted",
    };
    const result = await reconnectHandle(handle);
    expect(result).toEqual({ file });
  });

  it("returns offline permission when requestPermission is denied and getFile is never called", async () => {
    const getFile = vi.fn(async () => new File(["x"], "clip.mp4"));
    const handle: HandleLike = {
      name: "clip.mp4",
      getFile,
      queryPermission: async () => "prompt",
      requestPermission: async () => "denied",
    };
    const result = await reconnectHandle(handle);
    expect(result).toEqual({ offline: "permission" });
    expect(getFile).not.toHaveBeenCalled();
  });

  it("does not call requestPermission when queryPermission is granted and returns the file", async () => {
    const file = new File(["x"], "clip.mp4");
    const requestPermission = vi.fn(async () => "granted" as const);
    const handle: HandleLike = {
      name: "clip.mp4",
      getFile: async () => file,
      queryPermission: async () => "granted",
      requestPermission,
    };
    const result = await reconnectHandle(handle);
    expect(result).toEqual({ file });
    expect(requestPermission).not.toHaveBeenCalled();
  });
});

describe("sameFileAs", () => {
  it("returns true for same name and size", () => {
    expect(sameFileAs({ name: "a.mp4", size: 100 }, { name: "a.mp4", size: 100 })).toBe(true);
  });

  it("returns false for different size", () => {
    expect(sameFileAs({ name: "a.mp4", size: 100 }, { name: "a.mp4", size: 200 })).toBe(false);
  });

  it("returns false for different name", () => {
    expect(sameFileAs({ name: "a.mp4", size: 100 }, { name: "b.mp4", size: 100 })).toBe(false);
  });
});
