import { describe, expect, it } from "vitest";
import { createProject, createClip } from "@/lib/models/project";
import { exportFits } from "@/lib/phone/exportFits";
import {
  SIDEBAR_MIN_WIDTH,
  sortProjects,
  formatProjectDate,
  formatProjectSubtitle,
  readSidebarOpen,
  writeSidebarOpen,
  decideProjectSwitch,
  type SwitchGuardState,
} from "@/lib/projects/sidebarRules";

describe("sortProjects", () => {
  it("sorts most recently edited first without mutating input", () => {
    const p1 = createProject({ name: "P1" });
    const p2 = createProject({ name: "P2" });
    const p3 = createProject({ name: "P3" });

    // Set timestamps
    p1.updatedAt = 100;
    p2.updatedAt = 300;
    p3.updatedAt = 200;

    const input = [p1, p2, p3];
    const sorted = sortProjects(input);

    expect(sorted.map((p) => p.name)).toEqual(["P2", "P3", "P1"]);
    expect(input.map((p) => p.name)).toEqual(["P1", "P2", "P3"]);
  });

  it("breaks equal updatedAt ties by createdAt descending", () => {
    const p1 = createProject({ name: "P1" });
    const p2 = createProject({ name: "P2" });

    p1.updatedAt = 100;
    p1.createdAt = 10;

    p2.updatedAt = 100;
    p2.createdAt = 20;

    const sorted = sortProjects([p1, p2]);
    expect(sorted.map((p) => p.name)).toEqual(["P2", "P1"]);
  });
});

describe("formatProjectDate & formatProjectSubtitle", () => {
  const now = new Date(2026, 11, 21, 14, 0).getTime(); // Dec 21, 2026

  it("formats same day as Today", () => {
    const ts = new Date(2026, 11, 21, 10, 0).getTime();
    expect(formatProjectDate(ts, now)).toBe("Today");
  });

  it("formats yesterday as Yesterday", () => {
    const ts = new Date(2026, 11, 20, 10, 0).getTime();
    expect(formatProjectDate(ts, now)).toBe("Yesterday");
  });

  it("formats earlier same year as Month Day", () => {
    const ts = new Date(2026, 11, 10, 9, 0).getTime();
    expect(formatProjectDate(ts, now)).toBe("Dec 10");
  });

  it("formats prior year as Month Day, Year", () => {
    const ts = new Date(2025, 10, 5, 9, 0).getTime();
    expect(formatProjectDate(ts, now)).toBe("Nov 5, 2025");
  });

  it("formats subtitle with duration", () => {
    const p = createProject({ name: "Test" });
    p.updatedAt = new Date(2026, 11, 21, 10, 0).getTime();
    p.clips = [
      createClip({
        assetId: "a1",
        name: "c1",
        duration: 30,
        width: 1920,
        height: 1080,
        hasAudio: true,
      }),
    ];

    expect(formatProjectSubtitle(p, now)).toBe("Today · 0:30");
  });

  it("formats subtitle with 65s duration", () => {
    const p = createProject({ name: "Test" });
    p.updatedAt = new Date(2026, 11, 20, 10, 0).getTime();
    p.clips = [
      createClip({
        assetId: "a1",
        name: "c1",
        duration: 65,
        width: 1920,
        height: 1080,
        hasAudio: true,
      }),
    ];

    expect(formatProjectSubtitle(p, now)).toBe("Yesterday · 1:05");
  });

  it("formats subtitle with Empty for no clips", () => {
    const p = createProject({ name: "Test" });
    p.updatedAt = new Date(2025, 10, 5, 9, 0).getTime();
    p.clips = [];

    expect(formatProjectSubtitle(p, now)).toBe("Nov 5, 2025 · Empty");
  });
});

describe("readSidebarOpen & writeSidebarOpen", () => {
  it("returns true at SIDEBAR_MIN_WIDTH and above with empty storage", () => {
    const storage = {
      getItem: () => null,
      setItem: () => {},
    };
    expect(readSidebarOpen(SIDEBAR_MIN_WIDTH, storage)).toBe(true);
    expect(readSidebarOpen(SIDEBAR_MIN_WIDTH + 1, storage)).toBe(true);
  });

  it("returns false below SIDEBAR_MIN_WIDTH with empty storage", () => {
    const storage = {
      getItem: () => null,
      setItem: () => {},
    };
    expect(readSidebarOpen(900, storage)).toBe(false);
  });

  it("respects written false value", () => {
    const storage = {
      getItem: () => "0",
      setItem: () => {},
    };
    expect(readSidebarOpen(1600, storage)).toBe(false);
  });

  it("respects written true value", () => {
    const storage = {
      getItem: () => "1",
      setItem: () => {},
    };
    expect(readSidebarOpen(900, storage)).toBe(true);
  });

  it("writeSidebarOpen updates storage", () => {
    let storedValue: string | null = null;
    const storage = {
      getItem: () => storedValue,
      setItem: (_key: string, value: string) => {
        storedValue = value;
      },
    };

    writeSidebarOpen(false, storage);
    expect(storedValue).toBe("0");
    expect(readSidebarOpen(1600, storage)).toBe(false);

    writeSidebarOpen(true, storage);
    expect(storedValue).toBe("1");
    expect(readSidebarOpen(900, storage)).toBe(true);
  });
});

describe("decideProjectSwitch", () => {
  const baseState = (overrides: Partial<SwitchGuardState> = {}): SwitchGuardState => ({
    currentProjectId: "p1",
    targetProjectId: "p2",
    instagramRun: null,
    busyCount: 0,
    chatJobNames: [],
    reelRun: false,
    cleaningAudio: false,
    phoneRendering: false,
    momentOpen: false,
    ...overrides,
  });

  it("returns noop for same project", () => {
    const state = baseState({ targetProjectId: "p1" });
    expect(decideProjectSwitch(state)).toEqual({ kind: "noop" });
  });

  it("returns allow for idle", () => {
    const state = baseState();
    expect(decideProjectSwitch(state)).toEqual({ kind: "allow", closeMoment: false });
  });

  it("returns allow with closeMoment for open moment", () => {
    const state = baseState({ momentOpen: true });
    expect(decideProjectSwitch(state)).toEqual({ kind: "allow", closeMoment: true });
  });

  it("returns confirm for busyCount", () => {
    const state = baseState({ busyCount: 1 });
    const decision = decideProjectSwitch(state);
    expect(decision.kind).toBe("confirm");
    if (decision.kind === "confirm") {
      expect(decision.what).toContain("A job");
      expect(decision.what).toContain("captions");
      expect(decision.what).toContain("export");
      expect(decision.what).toContain("trailer");
    }
  });

  it("returns confirm for reelRun", () => {
    const state = baseState({ reelRun: true });
    const decision = decideProjectSwitch(state);
    expect(decision.kind).toBe("confirm");
    if (decision.kind === "confirm") {
      expect(decision.what).toContain("Making reels");
    }
  });

  it("returns confirm for chatJobNames", () => {
    const state = baseState({ chatJobNames: ["Following the person"] });
    const decision = decideProjectSwitch(state);
    expect(decision.kind).toBe("confirm");
    if (decision.kind === "confirm") {
      expect(decision.what).toContain("Following the person");
    }
  });

  it("returns confirm for cleaningAudio", () => {
    const state = baseState({ cleaningAudio: true });
    const decision = decideProjectSwitch(state);
    expect(decision.kind).toBe("confirm");
    if (decision.kind === "confirm") {
      expect(decision.what).toContain("Cleaning background noise");
    }
  });

  it("returns refuse for instagramRun", () => {
    const reason = "An Instagram countdown to Share is running.";
    const state = baseState({ instagramRun: reason });
    const decision = decideProjectSwitch(state);
    expect(decision.kind).toBe("refuse");
    if (decision.kind === "refuse") {
      expect(decision.reason).toContain(reason);
    }
  });

  it("returns refuse for instagramRun even if other jobs are running", () => {
    const reason = "An Instagram countdown to Share is running.";
    const state = baseState({
      instagramRun: reason,
      busyCount: 1,
      momentOpen: true,
    });
    const decision = decideProjectSwitch(state);
    expect(decision.kind).toBe("refuse");
    if (decision.kind === "refuse") {
      expect(decision.reason).toContain(reason);
    }
  });
});

describe("exportFits", () => {
  it("export from project A fits project A but not project B", () => {
    const pA = createProject({ name: "Project A" });
    const pB = createProject({ name: "Project B" });

    const exportData = { project: pA };

    expect(exportFits(exportData, pA)).toBe(true);
    expect(exportFits(exportData, pB)).toBe(false);
  });
});
