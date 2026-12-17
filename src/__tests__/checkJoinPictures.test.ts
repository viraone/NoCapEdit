import { describe, it, expect, vi, beforeEach } from "vitest";
import { createClip, createProject, type VideoProject } from "@/lib/models/project";
import { checkJoinPictures } from "@/lib/coach/checkJoinPictures";
import type { JoinReport } from "@/lib/coach/roughJoins";

vi.mock("@/lib/coach/pictureProbe", async () => {
  const actual = await vi.importActual<typeof import("@/lib/coach/pictureProbe")>("@/lib/coach/pictureProbe");
  return {
    ...actual,
    greyAt: vi.fn(),
    greyAtSource: vi.fn(),
  };
});

import { greyAt, greyAtSource } from "@/lib/coach/pictureProbe";

const grid = (value: number) => new Uint8Array(36 * 64).fill(value);

const makeProject = (
  aExtra: Partial<ReturnType<typeof createClip>> = {},
  bExtra: Partial<ReturnType<typeof createClip>> = {},
): VideoProject => {
  const p = createProject({ name: "test" });
  const a = createClip({ assetId: "a", name: "A", duration: 100, width: 1920, height: 1080, hasAudio: true });
  a.id = "A";
  a.inPoint = 0;
  a.outPoint = 10;
  Object.assign(a, aExtra);

  const b = createClip({ assetId: "a", name: "B", duration: 100, width: 1920, height: 1080, hasAudio: true });
  b.id = "B";
  b.inPoint = 50;
  b.outPoint = 60;
  Object.assign(b, bExtra);

  p.clips = [a, b];
  return p;
};

describe("checkJoinPictures", () => {
  beforeEach(() => {
    vi.mocked(greyAt).mockReset();
    vi.mocked(greyAtSource).mockReset();
  });

  it("(a) tight-start issue is capped by source similarity, with one frame of margin", async () => {
    const project = makeProject();
    const urls = {};
    const base: JoinReport[] = [
      {
        join: 1,
        at: 10,
        issues: [{ kind: "tight-start", clipId: "B", early: 0.2 }],
      },
    ];
    const signal = new AbortController().signal;

    // greyAtSource returns fill(100) when time >= 49.9, else fill(255)
    vi.mocked(greyAtSource).mockImplementation(async (_p, _u, _id, time) => {
      return time >= 49.9 ? grid(100) : grid(255);
    });

    // greyAt returns fill(100) always
    vi.mocked(greyAt).mockImplementation(async () => grid(100));

    const result = await checkJoinPictures(project, urls, base, signal);

    expect(result.length).toBe(1);
    expect(result[0].join).toBe(1);
    expect(result[0].issues.length).toBe(1);
    const issue = result[0].issues[0];
    expect(issue.kind).toBe("tight-start");
    if (issue.kind === "tight-start") {
      expect(issue.early).toBeCloseTo(0.06, 2);
    }
  });

  it("(b) tight-start issue is removed if source is different at cap", async () => {
    const project = makeProject();
    const urls = {};
    const base: JoinReport[] = [
      {
        join: 1,
        at: 10,
        issues: [{ kind: "tight-start", clipId: "B", early: 0.2 }],
      },
    ];
    const signal = new AbortController().signal;

    // greyAtSource returns fill(255) for time < 50, fill(100) for time >= 50
    vi.mocked(greyAtSource).mockImplementation(async (_p, _u, _id, time) => {
      return time < 50 ? grid(255) : grid(100);
    });

    vi.mocked(greyAt).mockImplementation(async () => grid(100));

    const result = await checkJoinPictures(project, urls, base, signal);

    expect(result).toEqual([]);
  });

  it("(c) picture-jump is detected", async () => {
    const project = makeProject();
    const urls = {};
    const base: JoinReport[] = [];
    const signal = new AbortController().signal;

    // greyAt returns fill(100) for time < 10, fill(100 + 255*0.2) for time >= 10
    // 255 * 0.2 = 51. 100 + 51 = 151.
    vi.mocked(greyAt).mockImplementation(async (_p, _u, time) => {
      return time < 10 ? grid(100) : grid(151);
    });

    const result = await checkJoinPictures(project, urls, base, signal);

    expect(result.length).toBe(1);
    expect(result[0].join).toBe(1);
    expect(result[0].issues.length).toBe(1);
    const issue = result[0].issues[0];
    expect(issue.kind).toBe("picture-jump");
    if (issue.kind === "picture-jump") {
      expect(issue.clipId).toBe("A");
    }
  });

  it("(d) no picture-jump if frames are similar", async () => {
    const project = makeProject();
    const urls = {};
    const base: JoinReport[] = [];
    const signal = new AbortController().signal;

    vi.mocked(greyAt).mockImplementation(async () => grid(100));

    const result = await checkJoinPictures(project, urls, base, signal);

    expect(result).toEqual([]);
  });

  it("(e) picture-jump skipped if transition exists", async () => {
    const project = makeProject({ transition: { type: "fade", duration: 0.5 } });
    const urls = {};
    const base: JoinReport[] = [];
    const signal = new AbortController().signal;

    // Frames differ by 0.2
    vi.mocked(greyAt).mockImplementation(async (_p, _u, time) => {
      return time < 10 ? grid(100) : grid(151);
    });

    const result = await checkJoinPictures(project, urls, base, signal);

    expect(result).toEqual([]);
  });

  it("(f) aborted signal returns base", async () => {
    const project = makeProject();
    const urls = {};
    const base: JoinReport[] = [
      {
        join: 1,
        at: 10,
        issues: [{ kind: "tight-start", clipId: "B", early: 0.2 }],
      },
    ];
    const controller = new AbortController();
    controller.abort();
    const signal = controller.signal;

    const result = await checkJoinPictures(project, urls, base, signal);

    expect(result).toEqual(base);
  });
});
