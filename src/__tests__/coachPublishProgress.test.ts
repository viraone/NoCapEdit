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

  it("gives null after check", () => {
    expect(nextPublishStep("check")).toBeNull();
  });
});

describe("nextLabel", () => {
  it("says Next: Post words after cover", () => {
    expect(nextLabel("cover")).toBe("Next: Post words");
  });

  it("says Next: Ready check after words", () => {
    expect(nextLabel("words")).toBe("Next: Ready check");
  });

  it("is null after check", () => {
    expect(nextLabel("check")).toBeNull();
  });
});

describe("publishStates", () => {
  it("numbers steps 1..3", () => {
    const states = publishStates({ cover: false, words: false, check: false }, "cover");
    expect(states.map((s) => s.number)).toEqual([1, 2, 3]);
  });

  it("copies done flags", () => {
    const states = publishStates({ cover: true, words: false, check: true }, "words");
    expect(states.map((s) => s.done)).toEqual([true, false, true]);
  });

  it("has exactly one active", () => {
    const states = publishStates({ cover: false, words: false, check: false }, "words");
    expect(states.filter((s) => s.active).length).toBe(1);
  });

  it("active follows the argument", () => {
    const states = publishStates({ cover: false, words: false, check: false }, "check");
    expect(states.find((s) => s.active)?.key).toBe("check");
  });
});

describe("usePublishProgress", () => {
  beforeEach(() => {
    usePublishProgress.setState({ coverSaved: {} });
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
});
