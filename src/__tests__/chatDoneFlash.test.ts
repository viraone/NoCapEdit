import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { useDoneFlash } from "@/lib/chat/doneFlash";

describe("doneFlash", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    useDoneFlash.getState().clear();
    vi.useRealTimers();
  });

  it("a) flash(2) sets at, default label, null preview", () => {
    useDoneFlash.getState().flash(2);
    const state = useDoneFlash.getState();
    expect(state.at).toBe(2);
    expect(state.label).toBe("Changed here");
    expect(state.preview).toBeNull();
  });

  it("b) flash(0, words) sets at and the two texts", () => {
    useDoneFlash.getState().flash(0, {
      label: "You're here",
      preview: "✓ At 0:00",
    });
    const state = useDoneFlash.getState();
    expect(state.at).toBe(0);
    expect(state.label).toBe("You're here");
    expect(state.preview).toBe("✓ At 0:00");
  });

  it("c) flash(2) twice raises count by 2", () => {
    const before = useDoneFlash.getState().count;
    useDoneFlash.getState().flash(2);
    useDoneFlash.getState().flash(2);
    const after = useDoneFlash.getState().count;
    expect(after - before).toBe(2);
  });

  it("d) flash(null) changes nothing and does not raise count", () => {
    useDoneFlash.getState().flash(2);
    const before = useDoneFlash.getState();
    useDoneFlash.getState().flash(null);
    const after = useDoneFlash.getState();
    expect(after.at).toBe(before.at);
    expect(after.label).toBe(before.label);
    expect(after.preview).toBe(before.preview);
    expect(after.count).toBe(before.count);
  });

  it("e) after 4000ms at and preview are null", () => {
    useDoneFlash.getState().flash(2, { preview: "x" });
    vi.advanceTimersByTime(4000);
    const state = useDoneFlash.getState();
    expect(state.at).toBeNull();
    expect(state.preview).toBeNull();
  });

  it("f) timer restarts on a second flash", () => {
    useDoneFlash.getState().flash(2, { preview: "x" });
    vi.advanceTimersByTime(3000);
    useDoneFlash.getState().flash(3, { preview: "y" });
    vi.advanceTimersByTime(3000);
    const state = useDoneFlash.getState();
    expect(state.at).toBe(3);
    expect(state.preview).toBe("y");
  });

  it("g) clear() sets at and preview to null", () => {
    useDoneFlash.getState().flash(2, { preview: "x" });
    useDoneFlash.getState().clear();
    const state = useDoneFlash.getState();
    expect(state.at).toBeNull();
    expect(state.preview).toBeNull();
  });
});
