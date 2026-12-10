import { describe, expect, it, vi } from "vitest";
import {
  SPARE_BYTES,
  hasRoomForCopy,
  saveCopyOrLink,
  type StorageRoom,
} from "@/lib/storage/saveCopy";

describe("hasRoomForCopy", () => {
  it("returns true when room is null", () => {
    expect(hasRoomForCopy(100, null)).toBe(true);
  });

  it("returns true when quota is 0", () => {
    const room: StorageRoom = { usage: 0, quota: 0 };
    expect(hasRoomForCopy(100, room)).toBe(true);
  });

  it("returns true when quota is negative", () => {
    const room: StorageRoom = { usage: 0, quota: -1 };
    expect(hasRoomForCopy(100, room)).toBe(true);
  });

  it("returns true when free space is exactly size + SPARE_BYTES", () => {
    const room: StorageRoom = { usage: 0, quota: 100 + SPARE_BYTES };
    expect(hasRoomForCopy(100, room)).toBe(true);
  });

  it("returns false when free space is one byte less than size + SPARE_BYTES", () => {
    const room: StorageRoom = { usage: 0, quota: 100 + SPARE_BYTES - 1 };
    expect(hasRoomForCopy(100, room)).toBe(false);
  });
});

describe("saveCopyOrLink", () => {
  it("copies when there is room", async () => {
    const copy = vi.fn(async () => "copied");
    const link = vi.fn(async () => "linked");
    const room = async (): Promise<StorageRoom> => ({ usage: 0, quota: 100 + SPARE_BYTES });
    const result = await saveCopyOrLink({ size: 100, room, copy, link });
    expect(result).toBe("copied");
    expect(copy).toHaveBeenCalled();
    expect(link).not.toHaveBeenCalled();
  });

  it("links without calling copy when there is no room", async () => {
    const copy = vi.fn(async () => "copied");
    const link = vi.fn(async () => "linked");
    const room = async (): Promise<StorageRoom> => ({ usage: 0, quota: 100 + SPARE_BYTES - 1 });
    const result = await saveCopyOrLink({ size: 100, room, copy, link });
    expect(result).toBe("linked");
    expect(copy).not.toHaveBeenCalled();
    expect(link).toHaveBeenCalled();
  });

  it("links when copy rejects", async () => {
    const copy = vi.fn(async () => {
      throw new Error("disk full");
    });
    const link = vi.fn(async () => "linked");
    const room = async (): Promise<StorageRoom> => ({ usage: 0, quota: 100 + SPARE_BYTES });
    const result = await saveCopyOrLink({ size: 100, room, copy, link });
    expect(result).toBe("linked");
    expect(copy).toHaveBeenCalled();
    expect(link).toHaveBeenCalled();
  });

  it("copies when room() rejects", async () => {
    const copy = vi.fn(async () => "copied");
    const link = vi.fn(async () => "linked");
    const room = async (): Promise<StorageRoom> => {
      throw new Error("no storage info");
    };
    const result = await saveCopyOrLink({ size: 100, room, copy, link });
    expect(result).toBe("copied");
    expect(copy).toHaveBeenCalled();
    expect(link).not.toHaveBeenCalled();
  });

  it("rejects when link rejects", async () => {
    const copy = vi.fn(async () => "copied");
    const link = vi.fn(async () => {
      throw new Error("link failed");
    });
    const room = async (): Promise<StorageRoom> => ({ usage: 0, quota: 100 + SPARE_BYTES - 1 });
    await expect(saveCopyOrLink({ size: 100, room, copy, link })).rejects.toThrow("link failed");
    expect(copy).not.toHaveBeenCalled();
  });
});
