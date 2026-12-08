import { beforeEach, describe, expect, it, vi } from "vitest";

function makeFakeStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => {
      store.clear();
    },
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() {
      return store.size;
    },
  };
}

async function loadTab() {
  vi.resetModules();
  return await import("@/lib/storage/tabMarks");
}

describe("tabMarks", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    vi.stubGlobal("localStorage", makeFakeStorage());
  });

  it("reports false when this tab never adopted the project", async () => {
    const tab = await loadTab();
    expect(tab.changedElsewhere("p1")).toBe(false);
  });

  it("flags the other tab after it writes, not the writer", async () => {
    const tabA = await loadTab();
    const tabB = await loadTab();
    tabA.adoptProject("p1");
    tabB.adoptProject("p1");
    tabB.markWritten("p1");
    expect(tabA.changedElsewhere("p1")).toBe(true);
    expect(tabB.changedElsewhere("p1")).toBe(false);
  });

  it("a behind tab stays behind after writing, and the other becomes true", async () => {
    const tabA = await loadTab();
    const tabB = await loadTab();
    tabA.adoptProject("p1");
    tabB.adoptProject("p1");
    tabB.markWritten("p1");
    expect(tabA.changedElsewhere("p1")).toBe(true);
    tabA.markWritten("p1");
    expect(tabA.changedElsewhere("p1")).toBe(true);
    expect(tabB.changedElsewhere("p1")).toBe(true);
  });

  it("adopting again clears the behind flag", async () => {
    const tabA = await loadTab();
    const tabB = await loadTab();
    tabA.adoptProject("p1");
    tabB.adoptProject("p1");
    tabB.markWritten("p1");
    expect(tabA.changedElsewhere("p1")).toBe(true);
    tabA.adoptProject("p1");
    expect(tabA.changedElsewhere("p1")).toBe(false);
  });

  it("own writes never count as changed elsewhere", async () => {
    const tabA = await loadTab();
    tabA.adoptProject("p1");
    tabA.markWritten("p1");
    tabA.markWritten("p1");
    expect(tabA.changedElsewhere("p1")).toBe(false);
  });

  it("a delete by the other tab (also markWritten) counts", async () => {
    const tabA = await loadTab();
    const tabB = await loadTab();
    tabA.adoptProject("p1");
    tabB.adoptProject("p1");
    tabB.markWritten("p1");
    expect(tabA.changedElsewhere("p1")).toBe(true);
  });

  it("localStorage that throws -> no throw and false", async () => {
    vi.unstubAllGlobals();
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("boom");
      },
      setItem: () => {
        throw new Error("boom");
      },
    });
    const tab = await loadTab();
    expect(() => tab.adoptProject("p1")).not.toThrow();
    expect(tab.changedElsewhere("p1")).toBe(false);
    expect(() => tab.markWritten("p1")).not.toThrow();
    expect(tab.changedElsewhere("p1")).toBe(false);
  });

  it("no localStorage at all -> no throw", async () => {
    vi.unstubAllGlobals();
    vi.stubGlobal("localStorage", undefined);
    const tab = await loadTab();
    expect(() => tab.adoptProject("p1")).not.toThrow();
    expect(tab.changedElsewhere("p1")).toBe(false);
    expect(() => tab.markWritten("p1")).not.toThrow();
  });

  it("isMarkKey matches only the right id and not null", async () => {
    const tab = await loadTab();
    expect(tab.isMarkKey("nocap.mark.p1", "p1")).toBe(true);
    expect(tab.isMarkKey("nocap.mark.p2", "p1")).toBe(false);
    expect(tab.isMarkKey(null, "p1")).toBe(false);
  });

  it("adopting with an older mark keeps the behind flag true", async () => {
    const tabA = await loadTab();
    const tabB = await loadTab();
    tabA.adoptProject("p1");
    tabB.adoptProject("p1");
    tabB.markWritten("p1");
    const seen = tabA.currentMark("p1");
    tabB.markWritten("p1");
    tabA.adoptProject("p1", seen);
    expect(tabA.changedElsewhere("p1")).toBe(true);
  });
});
