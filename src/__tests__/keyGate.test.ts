import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { needsKeyFirst, requireKey } from "@/lib/ai/keyGate";
import { useKeyUi } from "@/lib/ai/keyUiStore";
import { loadKey } from "@/lib/ai/userKey";
import type { SavedKey } from "@/lib/ai/userKey";

vi.mock("@/lib/ai/userKey", () => ({
  loadKey: vi.fn(),
}));

const mockedLoadKey = vi.mocked(loadKey);

function makeSavedKey(): SavedKey {
  return { company: "openai", key: "sk-test-key-1234567890", model: "gpt-4o", pictures: false };
}

beforeEach(() => {
  useKeyUi.setState({ windowOpen: false, startAfterKey: null });
  mockedLoadKey.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("needsKeyFirst", () => {
  it("returns true only when desktop is false and hasKey is false", () => {
    expect(needsKeyFirst({ desktop: false, hasKey: false })).toBe(true);
    expect(needsKeyFirst({ desktop: false, hasKey: true })).toBe(false);
    expect(needsKeyFirst({ desktop: true, hasKey: false })).toBe(false);
    expect(needsKeyFirst({ desktop: true, hasKey: true })).toBe(false);
  });
});

describe("closeWindow pending action", () => {
  it("runs the pending action when loadKey returns a key", () => {
    const action = vi.fn();
    useKeyUi.getState().openWindow({ then: action });
    mockedLoadKey.mockReturnValue(makeSavedKey());
    useKeyUi.getState().closeWindow();
    expect(action).toHaveBeenCalledTimes(1);
  });

  it("drops the pending action without running when loadKey returns null", () => {
    const action = vi.fn();
    useKeyUi.getState().openWindow({ then: action });
    mockedLoadKey.mockReturnValue(null);
    useKeyUi.getState().closeWindow();
    expect(action).not.toHaveBeenCalled();
    expect(useKeyUi.getState().startAfterKey).toBeNull();
  });

  it("runs the action only once if closeWindow is called twice", () => {
    const action = vi.fn();
    useKeyUi.getState().openWindow({ then: action });
    mockedLoadKey.mockReturnValue(makeSavedKey());
    useKeyUi.getState().closeWindow();
    useKeyUi.getState().closeWindow();
    expect(action).toHaveBeenCalledTimes(1);
  });
});

describe("openWindow without then", () => {
  it("leaves startAfterKey null", () => {
    useKeyUi.getState().openWindow();
    expect(useKeyUi.getState().startAfterKey).toBeNull();
  });
});

describe("requireKey", () => {
  it("runs the action at once when a key exists", () => {
    mockedLoadKey.mockReturnValue(makeSavedKey());
    const action = vi.fn();
    requireKey(action);
    expect(action).toHaveBeenCalledTimes(1);
  });

  it("runs the action at once when the window stub says desktop even with no key", () => {
    vi.stubGlobal("window", { nocapDesktop: { phone: {} } });
    mockedLoadKey.mockReturnValue(null);
    const action = vi.fn();
    requireKey(action);
    expect(action).toHaveBeenCalledTimes(1);
  });

  it("with no key on the website opens the window and does not run the action", () => {
    mockedLoadKey.mockReturnValue(null);
    const action = vi.fn();
    requireKey(action);
    expect(useKeyUi.getState().windowOpen).toBe(true);
    expect(action).not.toHaveBeenCalled();
    expect(useKeyUi.getState().startAfterKey).toBe(action);
  });
});
