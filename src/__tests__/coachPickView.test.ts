import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  readPickView,
  writePickView,
  effectivePickView,
  usePickView
} from "@/lib/coach/pickView";

describe("pickView", () => {
  beforeEach(() => {
    const store: Record<string, string> = {};
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store[key] ?? null,
      setItem: (key: string, value: string) => {
        store[key] = value;
      },
      removeItem: (key: string) => {
        delete store[key];
      }
    });
    usePickView.getState().reset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("readPickView returns null when nothing is saved, and effectivePickView(null) returns panel", () => {
    expect(readPickView()).toBeNull();
    expect(effectivePickView(null)).toBe("panel");
  });

  it("writePickView and readPickView roundtrip", () => {
    writePickView("timeline");
    expect(readPickView()).toBe("timeline");
    writePickView("panel");
    expect(readPickView()).toBe("panel");
  });

  it("invalid values in localStorage return null", () => {
    localStorage.setItem("nocap.coachPickView", "grid");
    expect(readPickView()).toBeNull();
    localStorage.setItem("nocap.coachPickView", "");
    expect(readPickView()).toBeNull();
  });

  it("usePickView setMode persists and survives restart", () => {
    usePickView.getState().setMode("timeline");
    expect(localStorage.getItem("nocap.coachPickView")).toBe("timeline");
    
    usePickView.setState({ mode: null, hydrated: false });
    usePickView.getState().init();
    
    expect(usePickView.getState().mode).toBe("timeline");
  });

  it("handles undefined localStorage", () => {
    vi.stubGlobal("localStorage", undefined);
    expect(readPickView()).toBeNull();
    expect(() => writePickView("timeline")).not.toThrow();
  });
});
