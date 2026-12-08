import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { VideoProject } from "@/lib/models/project";

const db = vi.hoisted(() => ({ getProject: vi.fn(), listProjectAssets: vi.fn(), saveProject: vi.fn() }));
const marks = vi.hoisted(() => ({ adoptProject: vi.fn(), changedElsewhere: vi.fn(), isMarkKey: vi.fn() }));

vi.mock("@/lib/storage/db", () => db);
vi.mock("@/lib/storage/tabMarks", () => marks);

import { flushSave, useEditor } from "@/store/editorStore";

function makeProject(): VideoProject {
  return { id: "p1", name: "p", clips: [], overlays: [], cues: [], updatedAt: 1 } as unknown as VideoProject;
}

async function load() {
  db.getProject.mockResolvedValue(makeProject());
  db.listProjectAssets.mockResolvedValue([]);
  await useEditor.getState().loadProject("p1");
}

describe("another tab changed the project", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useEditor.getState().unload();
    db.getProject.mockResolvedValue(undefined);
    db.listProjectAssets.mockResolvedValue([]);
    db.saveProject.mockResolvedValue(undefined);
    marks.adoptProject.mockReturnValue(undefined);
    marks.changedElsewhere.mockReturnValue(false);
    marks.isMarkKey.mockReturnValue(false);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("saves an edit and keeps otherTab false when no other tab changed it", async () => {
    marks.changedElsewhere.mockReturnValue(false);
    await load();
    useEditor.getState().update((p) => {
      p.name = "x";
    });
    await vi.advanceTimersByTimeAsync(1000);
    expect(db.saveProject).toHaveBeenCalledTimes(1);
    expect(useEditor.getState().otherTab).toBe(false);
  });

  it("does not save, sets otherTab and dirty when another tab changed it", async () => {
    marks.changedElsewhere.mockReturnValue(true);
    await load();
    useEditor.getState().update((p) => {
      p.name = "x";
    });
    await vi.advanceTimersByTimeAsync(1000);
    expect(db.saveProject).not.toHaveBeenCalled();
    expect(useEditor.getState().otherTab).toBe(true);
    expect(useEditor.getState().saveState).toBe("dirty");
    await vi.advanceTimersByTimeAsync(1000000);
    expect(db.saveProject).not.toHaveBeenCalled();
  });

  it("flushSave does not save while another tab is ahead", async () => {
    marks.changedElsewhere.mockReturnValue(true);
    await load();
    useEditor.getState().update((p) => {
      p.name = "x";
    });
    await flushSave();
    expect(db.saveProject).not.toHaveBeenCalled();
  });

  it("loadProject adopts the project", async () => {
    await load();
    expect(marks.adoptProject).toHaveBeenCalledWith("p1");
  });

  it("unload resets otherTab", async () => {
    marks.changedElsewhere.mockReturnValue(true);
    await load();
    useEditor.getState().update((p) => {
      p.name = "x";
    });
    await vi.advanceTimersByTimeAsync(1000);
    expect(useEditor.getState().otherTab).toBe(true);
    useEditor.getState().unload();
    expect(useEditor.getState().otherTab).toBe(false);
  });
});
