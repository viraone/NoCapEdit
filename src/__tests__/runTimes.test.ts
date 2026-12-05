import { describe, it, expect } from "vitest";
import {
  createRunTimer,
  durationText,
  runSummary,
  runDetails,
  loadRuns,
  saveRun,
  type RunTime,
  type RunStore,
} from "@/lib/edit/runTimes";

function makeClock(start = 0) {
  let t = start;
  return {
    now: () => t,
    advance: (ms: number) => {
      t += ms;
    },
  };
}

function makeStore(initial: Record<string, string> = {}): RunStore & { data: Record<string, string> } {
  const data: Record<string, string> = { ...initial };
  return {
    data,
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

function baseRun(over: Partial<RunTime> = {}): RunTime {
  return {
    projectId: "p1",
    at: 1700000000000,
    totalMs: 12000,
    steps: [],
    reels: [],
    cores: null,
    hidden: false,
    ended: "done",
    ...over,
  };
}

describe("durationText", () => {
  it("shows one decimal under 10 s", () => {
    expect(durationText(8400)).toBe("8.4 s");
    expect(durationText(0)).toBe("0.0 s");
    expect(durationText(9999)).toBe("10.0 s");
  });

  it("shows whole seconds from 10 s to under 60 s", () => {
    expect(durationText(10000)).toBe("10 s");
    expect(durationText(32000)).toBe("32 s");
    expect(durationText(59999)).toBe("1 min 0 s");
  });

  it("rounds first so 59600 ms gives 1 min 0 s", () => {
    expect(durationText(59600)).toBe("1 min 0 s");
  });

  it("shows min and s from 60 s", () => {
    expect(durationText(60000)).toBe("1 min 0 s");
    expect(durationText(580000)).toBe("9 min 40 s");
  });

  it("shows h and min from 1 hour", () => {
    expect(durationText(3600000)).toBe("1 h 0 min");
    expect(durationText(3720000)).toBe("1 h 2 min");
  });
});

describe("runSummary", () => {
  it("formats many reels with an average", () => {
    const run = baseRun({ totalMs: 580000, reels: Array.from({ length: 18 }, () => ({ title: "t", ms: 0, parts: {}, method: null })) });
    expect(runSummary(run)).toBe("18 reels in 9 min 40 s, about 32 s each");
  });

  it("formats one reel without 'each'", () => {
    const run = baseRun({ totalMs: 38000, reels: [{ title: "t", ms: 0, parts: {}, method: null }] });
    expect(runSummary(run)).toBe("1 reel in 38 s");
  });

  it("formats no reels", () => {
    const run = baseRun({ totalMs: 12000, reels: [] });
    expect(runSummary(run)).toBe("No reels, 12 s");
  });

  it("appends cancelled", () => {
    const run = baseRun({ totalMs: 12000, reels: [], ended: "cancelled" });
    expect(runSummary(run)).toBe("No reels, 12 s (cancelled)");
  });

  it("appends failed", () => {
    const run = baseRun({ totalMs: 12000, reels: [], ended: "failed" });
    expect(runSummary(run)).toBe("No reels, 12 s (stopped by an error)");
  });
});

describe("runDetails", () => {
  it("renders the full multi-line text", () => {
    const run = baseRun({
      at: 1700000000000,
      totalMs: 580000,
      steps: [
        { name: "Picking moments", ms: 6200 },
        { name: "Cutting reels", ms: 560000 },
      ],
      cores: 18,
      hidden: false,
      reels: [
        {
          title: "Title",
          ms: 38000,
          parts: { cut: 3100, import: 1000, follow: 12000, finish: 3000 },
          method: "copy",
        },
      ],
    });
    const expected = [
      "2023-11-14T22:13:20.000Z 1 reel in 9 min 40 s",
      "Steps: Picking moments 6.2 s · Cutting reels 9 min 20 s",
      "Computer: 18 processor cores · tab stayed visible",
      "1. Title: 38 s (cut 3.1 s copy, import 1.0 s, face following 12 s, finish 3.0 s)",
    ].join("\n");
    expect(runDetails(run)).toBe(expected);
  });

  it("omits the steps line when there are none", () => {
    const run = baseRun({ steps: [], reels: [] });
    const lines = runDetails(run).split("\n");
    expect(lines[1]).toContain("Computer:");
  });

  it("says cores unknown when null", () => {
    const run = baseRun({ cores: null, reels: [] });
    expect(runDetails(run)).toContain("processor cores unknown");
  });

  it("says tab was hidden when hidden", () => {
    const run = baseRun({ hidden: true, reels: [] });
    expect(runDetails(run)).toContain("tab was hidden for part of the run");
  });

  it("omits the method word when method is null", () => {
    const run = baseRun({
      reels: [{ title: "T", ms: 38000, parts: { cut: 3100 }, method: null }],
    });
    expect(runDetails(run)).toContain("1. T: 38 s (cut 3.1 s)");
  });

  it("lists only present parts in order", () => {
    const run = baseRun({
      reels: [{ title: "T", ms: 1000, parts: { follow: 1000, cut: 500 }, method: "hardware" }],
    });
    expect(runDetails(run)).toContain("1. T: 1.0 s (cut 0.5 s hardware, face following 1.0 s)");
  });
});

describe("createRunTimer", () => {
  it("records totalMs and at", () => {
    const clock = makeClock(100);
    const timer = createRunTimer({ projectId: "p", cores: 4, now: clock.now, wall: () => 5000 });
    clock.advance(250);
    const run = timer.finish("done");
    expect(run.totalMs).toBe(250);
    expect(run.at).toBe(5000);
    expect(run.projectId).toBe("p");
    expect(run.cores).toBe(4);
    expect(run.ended).toBe("done");
  });

  it("step adds time and passes on errors", async () => {
    const clock = makeClock(0);
    const timer = createRunTimer({ projectId: "p", cores: null, now: clock.now, wall: () => 0 });
    const v = await timer.step("a", async () => {
      clock.advance(10);
      return 1;
    });
    expect(v).toBe(1);
    await expect(
      timer.step("b", async () => {
        clock.advance(20);
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    const run = timer.finish("failed");
    expect(run.steps).toEqual([
      { name: "a", ms: 10 },
      { name: "b", ms: 20 },
    ]);
  });

  it("same step name twice adds up, order is first use", async () => {
    const clock = makeClock(0);
    const timer = createRunTimer({ projectId: "p", cores: null, now: clock.now, wall: () => 0 });
    await timer.step("x", async () => {
      clock.advance(5);
    });
    await timer.step("y", async () => {
      clock.advance(3);
    });
    await timer.step("x", async () => {
      clock.advance(7);
    });
    const run = timer.finish("done");
    expect(run.steps).toEqual([
      { name: "x", ms: 12 },
      { name: "y", ms: 3 },
    ]);
  });

  it("reel ms is from reel() to done(), parts accumulate, method last wins", async () => {
    const clock = makeClock(0);
    const timer = createRunTimer({ projectId: "p", cores: null, now: clock.now, wall: () => 0 });
    const r = timer.reel("R");
    clock.advance(100);
    await r.part("cut", async () => {
      clock.advance(10);
    });
    r.method("copy");
    await r.part("cut", async () => {
      clock.advance(5);
    });
    r.method("hardware");
    clock.advance(50);
    r.done();
    const run = timer.finish("done");
    expect(run.reels).toEqual([
      { title: "R", ms: 165, parts: { cut: 15 }, method: "hardware" },
    ]);
  });

  it("reel part accumulates on throw", async () => {
    const clock = makeClock(0);
    const timer = createRunTimer({ projectId: "p", cores: null, now: clock.now, wall: () => 0 });
    const r = timer.reel("R");
    await expect(
      r.part("import", async () => {
        clock.advance(8);
        throw new Error("x");
      }),
    ).rejects.toThrow("x");
    r.done();
    const run = timer.finish("done");
    expect(run.reels[0].parts.import).toBe(8);
  });

  it("only reels whose done() was called are in the result", () => {
    const clock = makeClock(0);
    const timer = createRunTimer({ projectId: "p", cores: null, now: clock.now, wall: () => 0 });
    timer.reel("A");
    const r = timer.reel("B");
    r.done();
    const run = timer.finish("done");
    expect(run.reels.map((x) => x.title)).toEqual(["B"]);
  });

  it("hidden is false until sawHidden()", () => {
    const clock = makeClock(0);
    const timer = createRunTimer({ projectId: "p", cores: null, now: clock.now, wall: () => 0 });
    expect(timer.finish("done").hidden).toBe(false);
    const timer2 = createRunTimer({ projectId: "p", cores: null, now: clock.now, wall: () => 0 });
    timer2.sawHidden();
    expect(timer2.finish("done").hidden).toBe(true);
  });
});

describe("loadRuns", () => {
  it("returns [] when missing", () => {
    expect(loadRuns(makeStore())).toEqual([]);
  });

  it("returns [] on broken JSON", () => {
    expect(loadRuns(makeStore({ "reelflow.reelRuns": "{not json" }))).toEqual([]);
  });

  it("returns [] on non-array", () => {
    expect(loadRuns(makeStore({ "reelflow.reelRuns": JSON.stringify({ a: 1 }) }))).toEqual([]);
  });

  it("returns [] on throwing store", () => {
    const store: RunStore = {
      getItem: () => {
        throw new Error("nope");
      },
      setItem: () => {},
    };
    expect(loadRuns(store)).toEqual([]);
  });

  it("skips invalid entries", () => {
    const valid = baseRun({ projectId: "ok" });
    const noProjectId = { ...valid, projectId: 123 };
    const noTotalMs = { ...valid, totalMs: "x" };
    const noSteps = { ...valid, steps: "x" };
    const noReels = { ...valid, reels: "x" };
    const raw = JSON.stringify([valid, noProjectId, noTotalMs, noSteps, noReels]);
    const result = loadRuns(makeStore({ "reelflow.reelRuns": raw }));
    expect(result.length).toBe(1);
    expect(result[0].projectId).toBe("ok");
  });
});

describe("saveRun", () => {
  it("puts run first, keeps 5, writes it", () => {
    const store = makeStore();
    let last: RunTime[] = [];
    for (let i = 0; i < 7; i++) {
      last = saveRun(store, baseRun({ projectId: `p${i}` }));
    }
    expect(last.length).toBe(5);
    expect(last[0].projectId).toBe("p6");
    const written = JSON.parse(store.data["reelflow.reelRuns"]);
    expect(written.length).toBe(5);
    expect(written[0].projectId).toBe("p6");
  });

  it("never throws when setItem throws", () => {
    const store: RunStore = {
      getItem: () => null,
      setItem: () => {
        throw new Error("quota");
      },
    };
    const result = saveRun(store, baseRun());
    expect(result.length).toBe(1);
  });
});
