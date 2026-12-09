import { describe, it, expect, beforeEach } from "vitest";
import {
  nextPublishStep,
  nextLabel,
  publishStates,
  usePublishProgress,
} from "@/lib/coach/publishProgress";

describe("nextPublishStep", () => {
  it("gives words after cover", () => {
    expect(nextPublishStep("cover")).toBe("words");
  });

  it("gives check after words", () => {
    expect(nextPublishStep("words")).toBe("check");
  });

  it("gives send after check", () => {
    expect(nextPublishStep("check")).toBe("send");
  });

  it("gives null after send", () => {
    expect(nextPublishStep("send")).toBeNull();
  });
});

describe("nextLabel", () => {
  it("says Next: Post words after cover", () => {
    expect(nextLabel("cover")).toBe("Next: Post words");
  });

  it("says Next: Ready check after words", () => {
    expect(nextLabel("words")).toBe("Next: Ready check");
  });

  it("says Next: Send after check", () => {
    expect(nextLabel("check")).toBe("Next: Send");
  });

  it("is null after send", () => {
    expect(nextLabel("send")).toBeNull();
  });
});

describe("publishStates", () => {
  it("numbers steps 1..4", () => {
    const states = publishStates({ cover: false, words: false, check: false, send: false }, "cover");
    expect(states.map((s) => s.number)).toEqual([1, 2, 3, 4]);
  });

  it("copies done flags", () => {
    const states = publishStates({ cover: true, words: false, check: true, send: false }, "words");
    expect(states.map((s) => s.done)).toEqual([true, false, true, false]);
  });

  it("has exactly one active", () => {
    const states = publishStates({ cover: false, words: false, check: false, send: false }, "words");
    expect(states.filter((s) => s.active).length).toBe(1);
  });

  it("active follows the argument", () => {
    const states = publishStates({ cover: false, words: false, check: false, send: false }, "check");
    expect(states.find((s) => s.active)?.key).toBe("check");
  });
});

describe("usePublishProgress", () => {
  beforeEach(() => {
    usePublishProgress.setState({ coverSaved: {}, exportRequested: false, reelWanted: false });
  });

  it("starts empty", () => {
    expect(usePublishProgress.getState().coverSaved).toEqual({});
  });

  it("markCoverSaved sets true for one project and not another", () => {
    usePublishProgress.getState().markCoverSaved("a");
    const saved = usePublishProgress.getState().coverSaved;
    expect(saved["a"]).toBe(true);
    expect(saved["b"]).toBeUndefined();
  });

  it("clearCover removes the key", () => {
    usePublishProgress.getState().markCoverSaved("a");
    usePublishProgress.getState().clearCover("a");
    expect(usePublishProgress.getState().coverSaved["a"]).toBeUndefined();
  });

  it("requestSend sets both flags", () => {
    usePublishProgress.getState().requestSend();
    expect(usePublishProgress.getState().exportRequested).toBe(true);
    expect(usePublishProgress.getState().reelWanted).toBe(true);
  });

  it("takeExportRequest returns true once then false and leaves reelWanted true", () => {
    usePublishProgress.getState().requestSend();
    expect(usePublishProgress.getState().takeExportRequest()).toBe(true);
    expect(usePublishProgress.getState().takeExportRequest()).toBe(false);
    expect(usePublishProgress.getState().reelWanted).toBe(true);
  });

  it("takeReelWanted returns true once then false and leaves exportRequested as it was", () => {
    usePublishProgress.getState().requestSend();
    expect(usePublishProgress.getState().takeReelWanted()).toBe(true);
    expect(usePublishProgress.getState().takeReelWanted()).toBe(false);
    expect(usePublishProgress.getState().exportRequested).toBe(true);
  });

  it("both take functions return false when nothing was requested", () => {
    expect(usePublishProgress.getState().takeExportRequest()).toBe(false);
    expect(usePublishProgress.getState().takeReelWanted()).toBe(false);
  });
});
