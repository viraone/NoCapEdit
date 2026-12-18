import { afterEach, describe, expect, it, vi } from "vitest";

type PlaybookModule = typeof import("@/lib/coach/playbook");

async function freshModule(): Promise<PlaybookModule> {
  vi.resetModules();
  return await import("@/lib/coach/playbook");
}

afterEach(() => {
  delete (globalThis as { window?: unknown }).window;
});

describe("playbookLine", () => {
  it("says the stamp when loaded", async () => {
    const m = await freshModule();
    expect(
      m.playbookLine({ status: "loaded", source: "playbook", values: m.BUILT_IN_VALUES, stamp: "Dec 17", problems: [], viewerAsks: [] })
    ).toBe("Playbook of Dec 17 loaded");
  });

  it("drops the stamp when it is empty", async () => {
    const m = await freshModule();
    expect(
      m.playbookLine({ status: "loaded", source: "playbook", values: m.BUILT_IN_VALUES, stamp: "", problems: [], viewerAsks: [] })
    ).toBe("Playbook loaded");
  });

  it("counts notes for partial", async () => {
    const m = await freshModule();
    expect(
      m.playbookLine({ status: "partial", source: "playbook", values: m.BUILT_IN_VALUES, stamp: "Dec 17", problems: ["a", "b"], viewerAsks: [] })
    ).toBe("Playbook of Dec 17 loaded (2 notes)");
    expect(
      m.playbookLine({ status: "partial", source: "playbook", values: m.BUILT_IN_VALUES, stamp: "Dec 17", problems: ["a"], viewerAsks: [] })
    ).toBe("Playbook of Dec 17 loaded (1 note)");
  });

  it("names the fallback for missing", async () => {
    const m = await freshModule();
    expect(
      m.playbookLine({ status: "missing", source: "built-in", values: m.BUILT_IN_VALUES, stamp: "", problems: [], viewerAsks: [] })
    ).toBe("Playbook not found, using built-in rules");
  });

  it("shows nothing for off and empty", async () => {
    const m = await freshModule();
    expect(m.playbookLine(m.BUILT_IN_STATE)).toBeNull();
    expect(
      m.playbookLine({ status: "empty", source: "built-in", values: m.BUILT_IN_VALUES, stamp: "", problems: [], viewerAsks: [] })
    ).toBeNull();
  });
});

describe("loadPlaybook", () => {
  it("returns a good reply and exposes its values", async () => {
    const values = {
      hookWordsMax: 9,
      extraBanned: ["x"],
      brandSpelling: "Acme",
      wrongSpellings: [],
      neverOpenOn: ["y"],
    };
    (globalThis as { window?: unknown }).window = {
      nocapDesktop: {
        playbook: {
          read: async () => ({ status: "loaded", source: "playbook", values, stamp: "Dec 17", problems: [] }),
        },
      },
    };
    const m = await freshModule();
    const state = await m.loadPlaybook();
    expect(state.status).toBe("loaded");
    expect(state.values.hookWordsMax).toBe(9);
    expect(m.playbookValues().hookWordsMax).toBe(9);
  });

  it("falls back to built-in for a garbage reply", async () => {
    (globalThis as { window?: unknown }).window = {
      nocapDesktop: {
        playbook: {
          read: async () => ({ status: 5 }),
        },
      },
    };
    const m = await freshModule();
    const state = await m.loadPlaybook();
    expect(state).toBe(m.BUILT_IN_STATE);
  });
});
