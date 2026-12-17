import { describe, it, expect, vi } from "vitest";

const { setNotice } = vi.hoisted(() => ({ setNotice: vi.fn() }));

vi.mock("@/store/editorStore", () => ({
  useEditor: { getState: () => ({ setNotice }) },
}));

const { planCleanup, cleanClipsAudio } = vi.hoisted(() => ({
  planCleanup: vi.fn(),
  cleanClipsAudio: vi.fn(),
}));

vi.mock("@/lib/audio/cleanClips", () => ({
  planCleanup,
  cleanClipsAudio,
}));

import { getCleanJob, runCleanJob, cancelCleanJob } from "@/lib/audio/cleanJob";

const project = { id: "p1", clips: [] as never[] };
const ids = ["c1", "c2"];

describe("cleanJob", () => {
  it("tracks the running job and clears it after resolve", async () => {
    planCleanup.mockReturnValue({ groups: [{ clipIds: ids }], skipped: [] });
    let resolve!: (v: { cleaned: number; skipped: never[] }) => void;
    cleanClipsAudio.mockReturnValue(new Promise((res) => { resolve = res; }));

    const p = runCleanJob(project, ids);
    expect(getCleanJob()).toEqual({ message: "Starting", progress: null, clipCount: 2 });
    resolve({ cleaned: 2, skipped: [] });
    await p;
    expect(getCleanJob()).toBeNull();
  });

  it("sets the right notice for 2, 0 and 1 cleaned clips", async () => {
    planCleanup.mockReturnValue({ groups: [{ clipIds: ids }], skipped: [] });
    setNotice.mockClear();

    cleanClipsAudio.mockResolvedValue({ cleaned: 2, skipped: [] });
    await runCleanJob(project, ids);
    expect(setNotice).toHaveBeenCalledWith("Cleaned up the audio of 2 clips.");

    cleanClipsAudio.mockResolvedValue({ cleaned: 0, skipped: [] });
    await runCleanJob(project, ids);
    expect(setNotice).toHaveBeenCalledWith("Nothing to clean up here.");

    cleanClipsAudio.mockResolvedValue({ cleaned: 1, skipped: [] });
    await runCleanJob(project, ids);
    expect(setNotice).toHaveBeenCalledWith("Cleaned up the clip audio.");
  });

  it("does not start a second job while one is running", async () => {
    planCleanup.mockReturnValue({ groups: [{ clipIds: ids }], skipped: [] });
    let resolve!: (v: { cleaned: number; skipped: never[] }) => void;
    cleanClipsAudio.mockReturnValue(new Promise((res) => { resolve = res; }));

    const p1 = runCleanJob(project, ids);
    const p2 = runCleanJob(project, ids);
    expect(cleanClipsAudio).toHaveBeenCalledTimes(1);
    resolve({ cleaned: 2, skipped: [] });
    await Promise.all([p1, p2]);
  });

  it("cancelCleanJob aborts the signal and sets no error notice", async () => {
    planCleanup.mockReturnValue({ groups: [{ clipIds: ids }], skipped: [] });
    setNotice.mockClear();
    cleanClipsAudio.mockImplementation(
      (_p: unknown, _ids: unknown, opts: { signal: AbortSignal }) =>
        new Promise((_res, rej) => {
          opts.signal.addEventListener("abort", () => {
            rej(new DOMException("x", "AbortError"));
          });
        }),
    );

    const p = runCleanJob(project, ids);
    cancelCleanJob();
    await p;
    expect(getCleanJob()).toBeNull();
    expect(setNotice).not.toHaveBeenCalled();
  });

  it("sets an error notice for other errors", async () => {
    planCleanup.mockReturnValue({ groups: [{ clipIds: ids }], skipped: [] });
    setNotice.mockClear();
    cleanClipsAudio.mockRejectedValue(new Error("boom"));

    await runCleanJob(project, ids);
    expect(setNotice).toHaveBeenCalledWith("Could not clean up the audio: boom");
  });
});
