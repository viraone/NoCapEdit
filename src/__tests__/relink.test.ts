import { describe, expect, it, vi } from "vitest";
import { reconnectAsset, relinkAsset, type RelinkDeps } from "@/lib/storage/relink";
import type { AssetRecord } from "@/lib/storage/db";
import type { HandleLike } from "@/lib/storage/assetHandle";

function makeRecord(overrides: Partial<AssetRecord> = {}): AssetRecord {
  return {
    id: "a1",
    projectId: "p1",
    name: "big.mp4",
    type: "video",
    size: 4093924259,
    blob: new Blob([]),
    createdAt: 0,
    ...overrides,
  };
}

function makeHandle(overrides: Partial<HandleLike> = {}): HandleLike {
  return {
    name: "big.mp4",
    getFile: async () => ({ name: "big.mp4", size: 4093924259 }) as File,
    ...overrides,
  };
}

describe("reconnectAsset", () => {
  it("returns not-linked when record has no handle", async () => {
    const record = makeRecord();
    const deps: RelinkDeps = {
      get: async () => record,
      put: async () => {},
      pickFile: async () => null,
    };
    const res = await reconnectAsset("a1", deps);
    expect(res).toEqual({ ok: false, reason: "not-linked" });
  });

  it("returns ok with file when handle is granted", async () => {
    const file = { name: "big.mp4", size: 4093924259 } as File;
    const handle = makeHandle({
      queryPermission: async () => "granted",
      getFile: async () => file,
    });
    const record = makeRecord({ handle });
    const deps: RelinkDeps = {
      get: async () => record,
      put: async () => {},
      pickFile: async () => null,
    };
    const res = await reconnectAsset("a1", deps);
    expect(res).toEqual({ ok: true, file });
  });

  it("returns permission when requestPermission is denied", async () => {
    const handle = makeHandle({
      queryPermission: async () => "prompt",
      requestPermission: async () => "denied",
    });
    const record = makeRecord({ handle });
    const deps: RelinkDeps = {
      get: async () => record,
      put: async () => {},
      pickFile: async () => null,
    };
    const res = await reconnectAsset("a1", deps);
    expect(res).toEqual({ ok: false, reason: "permission" });
  });

  it("returns missing when getFile throws NotFoundError", async () => {
    const err = new Error("not found");
    err.name = "NotFoundError";
    const handle = makeHandle({
      queryPermission: async () => "granted",
      getFile: async () => {
        throw err;
      },
    });
    const record = makeRecord({ handle });
    const deps: RelinkDeps = {
      get: async () => record,
      put: async () => {},
      pickFile: async () => null,
    };
    const res = await reconnectAsset("a1", deps);
    expect(res).toEqual({ ok: false, reason: "missing" });
  });
});

describe("relinkAsset", () => {
  it("returns cancelled and does not put when pickFile returns null", async () => {
    const record = makeRecord({ handle: makeHandle() });
    const put = vi.fn(async (record: AssetRecord) => { void record; });
    const deps: RelinkDeps = {
      get: async () => record,
      put,
      pickFile: async () => null,
    };
    const res = await relinkAsset("a1", deps);
    expect(res).toEqual({ ok: false, reason: "cancelled" });
    expect(put).not.toHaveBeenCalled();
  });

  it("returns different and does not put when picked file has other size", async () => {
    const record = makeRecord({ handle: makeHandle() });
    const put = vi.fn(async (record: AssetRecord) => { void record; });
    const pickedFile = { name: "big.mp4", size: 123 } as File;
    const deps: RelinkDeps = {
      get: async () => record,
      put,
      pickFile: async () => ({ handle: makeHandle(), file: pickedFile }),
    };
    const res = await relinkAsset("a1", deps);
    expect(res).toEqual({ ok: false, reason: "different" });
    expect(put).not.toHaveBeenCalled();
  });

  it("returns ok and puts updated record when same name and size", async () => {
    const oldHandle = makeHandle();
    const newHandle = makeHandle({ name: "big.mp4" });
    const record = makeRecord({ handle: oldHandle });
    const put = vi.fn(async (record: AssetRecord) => { void record; });
    const pickedFile = { name: "big.mp4", size: 4093924259 } as File;
    const deps: RelinkDeps = {
      get: async () => record,
      put,
      pickFile: async () => ({ handle: newHandle, file: pickedFile }),
    };
    const res = await relinkAsset("a1", deps);
    expect(res).toEqual({ ok: true, file: pickedFile });
    expect(put).toHaveBeenCalledTimes(1);
    const stored = put.mock.calls[0][0];
    expect(stored.handle).toBe(newHandle);
    expect(stored.blob.size).toBe(0);
    expect(stored.offline).toBeUndefined();
  });
});
