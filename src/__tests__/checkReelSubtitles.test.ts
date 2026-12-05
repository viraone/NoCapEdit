import { describe, it, expect, vi, beforeEach } from "vitest";
import type { VideoProject } from "@/lib/models/project";
import { scanForSubtitles } from "@/lib/captions/scanSubtitles";
import { clipsSignature, readMemory, saveChoice } from "@/lib/edit/reelSubtitles";
import { checkReelSubtitles } from "@/lib/edit/checkReelSubtitles";

vi.mock("@/lib/captions/scanSubtitles", () => ({ scanForSubtitles: vi.fn() }));

const store: Record<string, string> = {};
vi.stubGlobal("localStorage", {
  getItem: (k: string) => store[k] ?? null,
  setItem: (k: string, v: string) => { store[k] = v; },
  removeItem: (k: string) => { delete store[k]; },
});

const scan = vi.mocked(scanForSubtitles);

function src(id = "p1", clips = [{ assetId: "a", inPoint: 0, outPoint: 1 }]): VideoProject {
  return { id, clips } as unknown as VideoProject;
}

beforeEach(() => {
  vi.clearAllMocks();
  for (const k of Object.keys(store)) delete store[k];
});

describe("checkReelSubtitles", () => {
  it("scans once and remembers the verdict", async () => {
    scan.mockResolvedValue("yes");
    const s = src();
    await checkReelSubtitles(s);
    expect(scan).toHaveBeenCalledTimes(1);
    expect(readMemory(s.id, clipsSignature(s.clips)).found).toBe("yes");
  });

  it("second call does not scan", async () => {
    scan.mockResolvedValue("no");
    const s = src();
    await checkReelSubtitles(s);
    await checkReelSubtitles(s);
    expect(scan).toHaveBeenCalledTimes(1);
  });

  it("changed clips scan again", async () => {
    scan.mockResolvedValue("no");
    await checkReelSubtitles(src());
    await checkReelSubtitles(src("p1", [{ assetId: "b", inPoint: 0, outPoint: 1 }]));
    expect(scan).toHaveBeenCalledTimes(2);
  });

  it("null verdict is not remembered", async () => {
    scan.mockResolvedValue(null);
    const s = src();
    await checkReelSubtitles(s);
    expect(readMemory(s.id, clipsSignature(s.clips)).found).toBeNull();
  });

  it("saved user choice skips the scan", async () => {
    const s = src();
    saveChoice(s.id, clipsSignature(s.clips), true);
    await checkReelSubtitles(s);
    expect(scan).not.toHaveBeenCalled();
  });

  it("passes on an AbortError", async () => {
    const err = new Error("aborted");
    err.name = "AbortError";
    scan.mockRejectedValue(err);
    await expect(checkReelSubtitles(src())).rejects.toThrow("aborted");
  });
});
