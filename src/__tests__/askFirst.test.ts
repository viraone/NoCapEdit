import { describe, expect, it } from "vitest";
import {
  ALWAYS_RUN_KEY,
  alwaysRun,
  autoStart,
  setAlwaysRun,
  type Store,
} from "@/lib/coach/askFirst";

function fakeStore(): Store {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
}

describe("alwaysRun / setAlwaysRun", () => {
  it("is false by default", () => {
    expect(alwaysRun(fakeStore())).toBe(false);
  });

  it("is true after setAlwaysRun(true)", () => {
    const store = fakeStore();
    setAlwaysRun(true, store);
    expect(alwaysRun(store)).toBe(true);
    expect(store.getItem(ALWAYS_RUN_KEY)).toBe("1");
  });

  it("is false after setAlwaysRun(false)", () => {
    const store = fakeStore();
    setAlwaysRun(true, store);
    setAlwaysRun(false, store);
    expect(alwaysRun(store)).toBe(false);
    expect(store.getItem(ALWAYS_RUN_KEY)).toBeNull();
  });

  it("does not throw when store methods throw", () => {
    const throwing: Store = {
      getItem: () => {
        throw new Error("boom");
      },
      setItem: () => {
        throw new Error("boom");
      },
      removeItem: () => {
        throw new Error("boom");
      },
    };
    expect(alwaysRun(throwing)).toBe(false);
    expect(() => setAlwaysRun(true, throwing)).not.toThrow();
    expect(() => setAlwaysRun(false, throwing)).not.toThrow();
  });
});

describe("autoStart", () => {
  it("returns none when there are no clips", () => {
    expect(
      autoStart({
        hasClips: false,
        sameProject: false,
        status: "idle",
        always: true,
      })
    ).toBe("none");
  });

  it("returns none when sameProject and status is not idle", () => {
    expect(
      autoStart({
        hasClips: true,
        sameProject: true,
        status: "done",
        always: false,
      })
    ).toBe("none");
  });

  it("returns none when sameProject and status is error", () => {
    expect(
      autoStart({
        hasClips: true,
        sameProject: true,
        status: "error",
        always: false,
      })
    ).toBe("none");
  });

  it("returns run when always is true", () => {
    expect(
      autoStart({
        hasClips: true,
        sameProject: false,
        status: "idle",
        always: true,
      })
    ).toBe("run");
  });

  it("returns ask when always is false", () => {
    expect(
      autoStart({
        hasClips: true,
        sameProject: false,
        status: "idle",
        always: false,
      })
    ).toBe("ask");
  });

  it("returns ask when sameProject is false and status is done", () => {
    expect(
      autoStart({
        hasClips: true,
        sameProject: false,
        status: "done",
        always: false,
      })
    ).toBe("ask");
  });

  it("returns ask when sameProject is true and status is idle", () => {
    expect(
      autoStart({
        hasClips: true,
        sameProject: true,
        status: "idle",
        always: false,
      })
    ).toBe("ask");
  });
});

describe("autoStart when opened just to chat", () => {
  it("returns none when quiet is true and always is false", () => {
    expect(
      autoStart({
        hasClips: true,
        sameProject: false,
        status: "idle",
        always: false,
        quiet: true,
      })
    ).toBe("none");
  });

  it("returns none when quiet is true and always is true", () => {
    expect(
      autoStart({
        hasClips: true,
        sameProject: false,
        status: "idle",
        always: true,
        quiet: true,
      })
    ).toBe("none");
  });

  it("returns ask when quiet is false and always is false", () => {
    expect(
      autoStart({
        hasClips: true,
        sameProject: false,
        status: "idle",
        always: false,
        quiet: false,
      })
    ).toBe("ask");
  });

  it("returns run when quiet is missing and always is true", () => {
    expect(
      autoStart({
        hasClips: true,
        sameProject: false,
        status: "idle",
        always: true,
      })
    ).toBe("run");
  });
});
