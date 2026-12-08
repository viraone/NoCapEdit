import { beforeEach, describe, expect, it, vi } from "vitest";
import type { VideoProject } from "@/lib/models/project";

const db = vi.hoisted(() => ({ getProject: vi.fn() }));
const versions = vi.hoisted(() => ({ saveVersion: vi.fn(), sameEdit: vi.fn() }));
const marks = vi.hoisted(() => ({ adoptProject: vi.fn(), currentMark: vi.fn() }));
const store = vi.hoisted(() => ({ state: {} as Record<string, unknown>, saveNow: vi.fn() }));

vi.mock("@/lib/storage/db", () => db);
vi.mock("@/lib/storage/versions", () => versions);
vi.mock("@/lib/storage/tabMarks", () => marks);
vi.mock("@/store/editorStore", () => ({
  useEditor: {
    getState: () => ({ ...store.state, saveNow: store.saveNow }),
    setState: (p: Record<string, unknown>) => Object.assign(store.state, p),
  },
}));

import { keepThisTab, openOtherTab } from "@/store/otherTab";

function makeProject(): VideoProject {
  return { id: "p1", name: "p", clips: [], overlays: [], cues: [], updatedAt: 1 } as unknown as VideoProject;
}

describe("keepThisTab", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    store.state = { project: makeProject(), otherTab: true };
    store.saveNow.mockResolvedValue(undefined);
    versions.sameEdit.mockReturnValue(false);
    versions.saveVersion.mockResolvedValue(undefined);
    marks.adoptProject.mockReturnValue(undefined);
    marks.currentMark.mockReturnValue("m1");
  });

  it("saves THEIR copy as a version, adopts, clears otherTab, calls saveNow", async () => {
    const theirs = makeProject();
    db.getProject.mockResolvedValue(theirs);
    await keepThisTab();
    expect(versions.saveVersion).toHaveBeenCalledWith(theirs, "From your other tab");
    expect(marks.adoptProject).toHaveBeenCalledWith("p1", "m1");
    expect(store.state.otherTab).toBe(false);
    expect(store.saveNow).toHaveBeenCalled();
  });

  it("when saveVersion rejects does not call saveNow or adoptProject", async () => {
    const theirs = makeProject();
    db.getProject.mockResolvedValue(theirs);
    versions.saveVersion.mockRejectedValue(new Error("full"));
    await expect(keepThisTab()).rejects.toThrow("full");
    expect(store.saveNow).not.toHaveBeenCalled();
    expect(marks.adoptProject).not.toHaveBeenCalled();
  });

  it("when theirs is undefined rejects and does not save", async () => {
    db.getProject.mockResolvedValue(undefined);
    await expect(keepThisTab()).rejects.toThrow("deleted in the other tab");
    expect(versions.saveVersion).not.toHaveBeenCalled();
  });
});

describe("openOtherTab", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    store.state = { project: makeProject(), saveState: "dirty", otherTab: true };
    versions.sameEdit.mockReturnValue(false);
    versions.saveVersion.mockResolvedValue(undefined);
  });

  it("with saveState dirty saves MY copy then reloads", async () => {
    const theirs = makeProject();
    db.getProject.mockResolvedValue(theirs);
    const reload = vi.fn();
    await openOtherTab(reload);
    expect(versions.saveVersion).toHaveBeenCalledWith(store.state.project, "Unsaved changes from another tab");
    expect(reload).toHaveBeenCalled();
  });

  it("with saveState saved reloads without saving a version", async () => {
    store.state.saveState = "saved";
    const reload = vi.fn();
    await openOtherTab(reload);
    expect(versions.saveVersion).not.toHaveBeenCalled();
    expect(reload).toHaveBeenCalled();
  });

  it("when saveVersion rejects, reload is not called", async () => {
    const theirs = makeProject();
    db.getProject.mockResolvedValue(theirs);
    versions.saveVersion.mockRejectedValue(new Error("full"));
    const reload = vi.fn();
    await expect(openOtherTab(reload)).rejects.toThrow("full");
    expect(reload).not.toHaveBeenCalled();
  });
});
