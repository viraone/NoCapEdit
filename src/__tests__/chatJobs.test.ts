import { describe, expect, it } from "vitest";
import { runJob, stopJobs, jobNames, useChatJobs } from "@/lib/chat/jobs";

const gate = () => {
  let open!: () => void;
  const p = new Promise<void>((r) => {
    open = r;
  });
  return { p, open };
};

describe("chat jobs", () => {
  it("a job that finishes returns done and the list is empty afterwards", async () => {
    const result = await runJob("A", async () => {});
    expect(result).toBe("done");
    expect(useChatJobs.getState().running).toEqual([]);
  });

  it("jobNames reflects running jobs", async () => {
    const g = gate();
    const p = runJob("A", async () => {
      await g.p;
    });
    expect(jobNames()).toEqual(["A"]);
    g.open();
    await p;
    expect(jobNames()).toEqual([]);
  });

  it("stopJobs aborts a waiting job and returns stopped", async () => {
    const p = runJob("A", (signal) => {
      return new Promise<void>((_, reject) => {
        signal.addEventListener("abort", () => {
          reject(new Error("aborted"));
        });
      });
    });
    expect(stopJobs()).toEqual(["A"]);
    const result = await p;
    expect(result).toBe("stopped");
    expect(useChatJobs.getState().running).toEqual([]);
  });

  it("a job whose work resolves after stopJobs still returns stopped", async () => {
    const g = gate();
    const p = runJob("A", async () => {
      await g.p;
    });
    stopJobs();
    g.open();
    const result = await p;
    expect(result).toBe("stopped");
    expect(useChatJobs.getState().running).toEqual([]);
  });

  it("a job whose work throws without being stopped rejects", async () => {
    const p = runJob("A", async () => {
      throw new Error("boom");
    });
    await expect(p).rejects.toThrow("boom");
    expect(useChatJobs.getState().running).toEqual([]);
  });

  it("stopJobs with nothing running returns empty array", () => {
    expect(stopJobs()).toEqual([]);
  });

  it("two jobs running: jobNames and stopJobs return both names", async () => {
    const gA = gate();
    const gB = gate();
    const pA = runJob("A", async () => {
      await gA.p;
    });
    const pB = runJob("B", async () => {
      await gB.p;
    });
    expect(jobNames()).toEqual(["A", "B"]);
    expect(stopJobs()).toEqual(["A", "B"]);
    gA.open();
    gB.open();
    await pA;
    await pB;
    expect(useChatJobs.getState().running).toEqual([]);
  });
});
