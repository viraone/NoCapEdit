import { describe, it, expect, vi } from "vitest";
import { extraTimes, addCopies } from "@/lib/schedule/extraTimes";
import { toLocalInput } from "@/lib/schedule/scheduleForm";
import type { ScheduleWanted } from "@/lib/schedule/scheduleBridge";

const now = new Date(2030, 0, 15, 12, 0).getTime();
const t = (n: number) => toLocalInput(now + n * 60_000);
const wanted: ScheduleWanted = {
  at: now, audience: "story", highlight: "",
  options: { mute: false, overlay: "", overlayAt: "top", linkUrl: "", linkLabel: "", linkAt: "bottom", music: null, mentions: [] },
};
const api = {
  duplicate: vi.fn().mockResolvedValue({ draftId: "d" }),
  add: vi.fn().mockResolvedValue({ ok: true }),
  discard: vi.fn(),
  setMeta: vi.fn().mockResolvedValue(undefined),
};
const asApi = api as unknown as Parameters<typeof addCopies>[0];

describe("extraTimes", () => {
  it("sorts times", () => {
    const r = extraTimes(now, [t(20), t(10)], now);
    expect(r).toEqual({ ok: true, times: [now + 10 * 60_000, now + 20 * 60_000] });
  });
  it("refuses non-time", () => expect(extraTimes(now, ["x"], now).ok).toBe(false));
  it("refuses past", () => expect(extraTimes(now, [t(-1)], now).ok).toBe(false));
  it("refuses 4 min from main", () => expect(extraTimes(now, [t(4)], now).ok).toBe(false));
  it("refuses 4 min from extra", () => expect(extraTimes(now, [t(10), t(14)], now).ok).toBe(false));
  it("refuses more than 3", () => expect(extraTimes(now, [t(10), t(20), t(30), t(40)], now).ok).toBe(false));
  it("allows 5 min apart", () => expect(extraTimes(now, [t(5), t(10)], now).ok).toBe(true));
});

describe("addCopies", () => {
  it("calls add with each at and returns []", async () => {
    const times = [now + 10 * 60_000, now + 20 * 60_000];
    const failed = await addCopies(asApi, "id", wanted, times, { repeat: false });
    expect(failed).toEqual([]);
    expect(api.add).toHaveBeenCalledTimes(2);
    expect(api.add).toHaveBeenCalledWith("d", { ...wanted, at: times[0] });
    expect(api.add).toHaveBeenCalledWith("d", { ...wanted, at: times[1] });
  });
  it("reports refused add, discards, continues", async () => {
    api.add.mockResolvedValueOnce({ ok: false, why: "no" });
    const failed = await addCopies(asApi, "id", wanted, [now + 10 * 60_000, now + 20 * 60_000], { repeat: false });
    expect(failed).toEqual([{ at: now + 10 * 60_000, why: "no" }]);
    expect(api.discard).toHaveBeenCalledWith("d");
    expect(api.add).toHaveBeenCalledTimes(2);
  });
  it("reports null duplicate", async () => {
    api.duplicate.mockResolvedValueOnce(null);
    const failed = await addCopies(asApi, "id", wanted, [now + 10 * 60_000], { repeat: false });
    expect(failed).toEqual([{ at: now + 10 * 60_000, why: "the video could not be copied" }]);
  });
  it("reports rejected duplicate", async () => {
    api.duplicate.mockRejectedValueOnce(new Error("x"));
    const failed = await addCopies(asApi, "id", wanted, [now + 10 * 60_000], { repeat: false });
    expect(failed).toEqual([{ at: now + 10 * 60_000, why: "the app did not answer; look in the list before adding it again" }]);
  });
});
