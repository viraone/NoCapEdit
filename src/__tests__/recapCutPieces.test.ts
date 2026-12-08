// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FFmpeg } from "@ffmpeg/ffmpeg";
import { cutEach } from "@/lib/recap/cutPieces";
import { FFmpegHungError, ffmpegEngine } from "@/lib/ffmpegEngine";

type Info = { multithreaded: boolean; native: boolean; source: "local" | "cdn" };

const PIECES = [
  { start: 5, seconds: 10 },
  { start: 100, seconds: 30 },
  { start: 200, seconds: 20 },
];

let loadImpl: () => Promise<Info>;
let execImpl: (args: string[], onTime?: (seconds: number) => void) => Promise<number>;
let calls: string[] = [];
let execArgs: string[][] = [];
let loadCount = 0;
let cancelCount = 0;
let mountCount = 0;

function after(args: string[], flag: string): string {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : "";
}

beforeEach(() => {
  calls = [];
  execArgs = [];
  loadCount = 0;
  cancelCount = 0;
  mountCount = 0;
  loadImpl = async () => ({ multithreaded: true, native: false, source: "local" });
  execImpl = async () => 0;

  vi.spyOn(ffmpegEngine, "load").mockImplementation(async () => {
    loadCount++;
    calls.push("load");
    return loadImpl();
  });
  vi.spyOn(ffmpegEngine, "mountInputs").mockImplementation(async () => {
    mountCount++;
    calls.push("mount");
    return { inputPath: (n: string) => n, release: async () => {} };
  });
  vi.spyOn(ffmpegEngine, "exec").mockImplementation(async (args, onTime) => {
    calls.push("exec");
    execArgs.push(args);
    return execImpl(args, onTime as ((seconds: number) => void) | undefined);
  });
  vi.spyOn(ffmpegEngine, "cancel").mockImplementation(() => {
    cancelCount++;
    calls.push("cancel");
  });
  vi.spyOn(ffmpegEngine, "recentLogs").mockImplementation(() => "log");
  vi.spyOn(ffmpegEngine, "stalled").mockImplementation(() => new FFmpegHungError(true));
  vi.spyOn(ffmpegEngine, "instance", "get").mockImplementation(() => ({
    readFile: async (name: string) => {
      calls.push(`read:${name}`);
      return new Uint8Array([1, 2, 3]);
    },
    deleteFile: async (name: string) => {
      calls.push(`delete:${name}`);
    },
  }) as unknown as FFmpeg);
});

afterEach(() => {
  vi.restoreAllMocks();
  ffmpegEngine.preferSingleThread = false;
});

describe("cutEach", () => {
  it("runs one command per piece on the threaded engine, each with its own seek", async () => {
    const onProgress = vi.fn();
    const blobs = await cutEach(new Blob(["x"]), PIECES, { onProgress });
    expect(ffmpegEngine.exec).toHaveBeenCalledTimes(3);
    expect(execArgs).toHaveLength(3);
    for (const args of execArgs) expect(args.filter((a) => a === "-i")).toHaveLength(1);
    expect(after(execArgs[0], "-ss")).toBe("5.000");
    expect(after(execArgs[1], "-ss")).toBe("100.000");
    expect(after(execArgs[2], "-ss")).toBe("200.000");
    expect(after(execArgs[0], "-t")).toBe("10.000");
    expect(after(execArgs[1], "-t")).toBe("30.000");
    expect(after(execArgs[2], "-t")).toBe("20.000");
    expect(blobs).toHaveLength(3);
    expect(mountCount).toBe(1);
    // The first output is read and deleted before the second exec starts.
    const firstExec = calls.indexOf("exec");
    const secondExec = calls.indexOf("exec", firstExec + 1);
    const firstRead = calls.findIndex((c) => c.startsWith("read:"));
    const firstDelete = calls.findIndex((c) => c.startsWith("delete:"));
    expect(firstRead).toBeGreaterThan(firstExec);
    expect(firstDelete).toBeGreaterThan(firstRead);
    expect(firstDelete).toBeLessThan(secondExec);
  });

  it("runs a single command with every piece on the single-threaded engine", async () => {
    loadImpl = async () => ({ multithreaded: false, native: false, source: "local" });
    const blobs = await cutEach(new Blob(["x"]), PIECES);
    expect(ffmpegEngine.exec).toHaveBeenCalledTimes(1);
    expect(execArgs[0].filter((a) => a === "-i")).toHaveLength(3);
    expect(blobs).toHaveLength(3);
  });

  it("runs a single command on the native engine", async () => {
    loadImpl = async () => ({ multithreaded: true, native: true, source: "local" });
    await cutEach(new Blob(["x"]), PIECES);
    expect(ffmpegEngine.exec).toHaveBeenCalledTimes(1);
  });

  it("reports progress from each command against the total", async () => {
    const onProgress = vi.fn();
    let n = 0;
    execImpl = async (_args, onTime) => {
      n++;
      onTime?.(n === 1 ? 5 : 15);
      return 0;
    };
    await cutEach(new Blob(["x"]), [{ start: 0, seconds: 10 }, { start: 50, seconds: 30 }], { onProgress });
    const fractions = onProgress.mock.calls.map((c) => c[0] as number);
    expect(fractions).toContain(0.125);
    expect(fractions).toContain(0.625);
    expect(fractions.indexOf(0.125)).toBeLessThan(fractions.indexOf(0.625));
  });

  it("rejects with AbortError when the signal aborts during the first command", async () => {
    const controller = new AbortController();
    execImpl = async () => {
      controller.abort();
      return 0;
    };
    const err = await cutEach(new Blob(["x"]), PIECES, { signal: controller.signal }).catch((e) => e);
    expect(err).toBeInstanceOf(DOMException);
    expect(err.name).toBe("AbortError");
    expect(ffmpegEngine.exec).toHaveBeenCalledTimes(1);
  });

  it("rejects with a clear message when a command exits non-zero", async () => {
    execImpl = async () => 1;
    await expect(cutEach(new Blob(["x"]), PIECES)).rejects.toThrow(/Could not cut the trailer/);
    expect(ffmpegEngine.exec).toHaveBeenCalledTimes(1);
  });

  it("retries single-threaded after a threaded hang", async () => {
    let loads = 0;
    loadImpl = async () => {
      loads++;
      return loads === 1 ? { multithreaded: true, native: false, source: "local" } : { multithreaded: false, native: false, source: "local" };
    };
    let execs = 0;
    execImpl = async () => {
      execs++;
      if (execs === 1) throw new FFmpegHungError(true);
      return 0;
    };
    const blobs = await cutEach(new Blob(["x"]), PIECES);
    expect(blobs).toHaveLength(3);
    expect(cancelCount).toBeGreaterThanOrEqual(1);
    expect(ffmpegEngine.preferSingleThread).toBe(true);
  });

  it("gives up after a second threaded hang", async () => {
    execImpl = async () => {
      throw new FFmpegHungError(true);
    };
    const err = await cutEach(new Blob(["x"]), PIECES).catch((e) => e);
    expect(err).toBeInstanceOf(FFmpegHungError);
    expect(loadCount).toBe(2);
  });

  it("does not retry a single-threaded hang", async () => {
    loadImpl = async () => ({ multithreaded: false, native: false, source: "local" });
    execImpl = async () => {
      throw new FFmpegHungError(false);
    };
    await expect(cutEach(new Blob(["x"]), PIECES)).rejects.toBeInstanceOf(FFmpegHungError);
    expect(loadCount).toBe(1);
  });
});
