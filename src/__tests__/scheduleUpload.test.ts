import { describe, expect, it } from "vitest";
import { uploadForSchedule, type ScheduleDraft } from "@/lib/schedule/scheduleBridge";

const draft: ScheduleDraft = { draftId: "id-1", name: "n", source: "video", thumb: "" };

function fakeApi(fail?: Error) {
  const calls: string[] = [];
  const lengths: number[] = [];
  return {
    calls,
    lengths,
    begin: async () => {
      calls.push("begin");
      return "id-1";
    },
    write: async (_id: string, data: Uint8Array) => {
      if (fail) throw fail;
      calls.push("write");
      lengths.push(data.length);
    },
    fromUpload: async () => {
      calls.push("fromUpload");
      return draft;
    },
    discard: async (id: string) => {
      calls.push(`discard:${id}`);
    },
  };
}

describe("uploadForSchedule", () => {
  it("writes a 20 MB video in three pieces and returns the draft", async () => {
    const blob = new Blob([new Uint8Array(20 * 1024 * 1024)]);
    const api = fakeApi();
    await expect(uploadForSchedule(api, blob, "n", new AbortController().signal)).resolves.toEqual(draft);
    expect(api.calls).toEqual(["begin", "write", "write", "write", "fromUpload"]);
    expect(api.lengths.reduce((a, b) => a + b, 0)).toBe(blob.size);
  });

  it("discards the upload when a write fails", async () => {
    const boom = new Error("boom");
    const api = fakeApi(boom);
    await expect(uploadForSchedule(api, new Blob(["x"]), "n", new AbortController().signal)).rejects.toBe(boom);
    expect(api.calls).toContain("discard:id-1");
  });

  it("does nothing when already stopped", async () => {
    const api = fakeApi();
    const controller = new AbortController();
    controller.abort();
    await expect(uploadForSchedule(api, new Blob(["x"]), "n", controller.signal)).rejects.toMatchObject({ name: "AbortError" });
    expect(api.calls).toEqual([]);
  });
});
