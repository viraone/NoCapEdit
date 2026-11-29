import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useRecap } from "@/lib/recap/recapStore";
import { saveSession, loadSession } from "@/lib/recap/recapSession";

describe("recapStore restore", () => {
  let store: Map<string, string>;

  beforeEach(() => {
    store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    });
    useRecap.setState({ key: "", laughs: null, kept: [], edits: {}, opensWith: null, job: null, making: null });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("restore puts back laughs, kept and edits from a saved session", () => {
    const laughs = [{ id: "c1:5.00", clipId: "c1", start: 5, end: 7, score: 1 }];
    const session = { key: "p1|c1|0|60|1", laughs, kept: ["c1:5.00"], edits: { "c1:5.00": { pieces: [{ start: 5, end: 6 }] } }, opensWith: "c1:5.00" };
    saveSession("p1", session);
    useRecap.getState().restore("p1", "p1|c1|0|60|1");
    const s = useRecap.getState();
    expect(s.laughs).toEqual(laughs);
    expect(s.kept).toEqual(["c1:5.00"]);
    expect(s.edits).toEqual({ "c1:5.00": { pieces: [{ start: 5, end: 6 }] } });
    expect(s.opensWith).toBe("c1:5.00");
  });

  it("restore with a different key leaves laughs null and does not delete the session", () => {
    const laughs = [{ id: "c1:5.00", clipId: "c1", start: 5, end: 7, score: 1 }];
    const session = { key: "p1|c1|0|60|1", laughs, kept: ["c1:5.00"], edits: {}, opensWith: null };
    saveSession("p1", session);
    useRecap.getState().restore("p1", "p1|c1|0|60|2");
    expect(useRecap.getState().laughs).toBeNull();
    expect(loadSession("p1")).toEqual(session);
  });

  it("after restore, toggleKeep is written to storage", () => {
    const laughs = [{ id: "c1:5.00", clipId: "c1", start: 5, end: 7, score: 1 }];
    const session = { key: "p1|c1|0|60|1", laughs, kept: [], edits: {}, opensWith: null };
    saveSession("p1", session);
    useRecap.getState().restore("p1", "p1|c1|0|60|1");
    useRecap.getState().toggleKeep("c1:5.00");
    expect(loadSession("p1")?.kept).toEqual(["c1:5.00"]);
  });

  it("restore for another project with nothing saved clears laughs and kept, and p1's session is still there", () => {
    const laughs = [{ id: "c1:5.00", clipId: "c1", start: 5, end: 7, score: 1 }];
    const session = { key: "p1|c1|0|60|1", laughs, kept: ["c1:5.00"], edits: {}, opensWith: null };
    saveSession("p1", session);
    useRecap.getState().restore("p1", "p1|c1|0|60|1");
    useRecap.getState().restore("p2", "p2|c2|0|60|1");
    const s = useRecap.getState();
    expect(s.laughs).toBeNull();
    expect(s.kept).toEqual([]);
    expect(loadSession("p1")).toEqual(session);
  });
});
