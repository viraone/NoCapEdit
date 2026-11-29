import { describe, it, expect } from "vitest";
import { snapshotCuts, isSetAside, activeCuts } from "@/lib/recap/setAside";
import type { MomentEdit } from "@/lib/recap/momentEdits";

describe("setAside", () => {
  const editA: MomentEdit = { pieces: [{ start: 1, end: 2 }] };
  const editB: MomentEdit = { pieces: [{ start: 3, end: 4 }] };
  const editC: MomentEdit = { pieces: [{ start: 5, end: 6 }] };

  it("snapshotCuts records pieces for ids that have edits", () => {
    const edits = { a: editA, b: editB };
    const snapshot = snapshotCuts(["a", "b", "missing"], edits);
    expect(snapshot).toEqual({
      a: JSON.stringify(editA.pieces),
      b: JSON.stringify(editB.pieces),
    });
    expect(snapshot.missing).toBeUndefined();
  });

  it("isSetAside is true only when edit exists and matches snapshot", () => {
    const edits = { a: editA };
    const setAside = { a: JSON.stringify(editA.pieces) };
    expect(isSetAside("a", edits, setAside)).toBe(true);
    expect(isSetAside("b", edits, setAside)).toBe(false);
  });

  it("a changed edit is no longer set aside", () => {
    const setAside = { a: JSON.stringify(editA.pieces) };
    const changedEdit: MomentEdit = { pieces: [{ start: 1, end: 3 }] };
    const editsChanged = { a: changedEdit };
    expect(isSetAside("a", editsChanged, setAside)).toBe(false);
  });

  it("undoing back to the old pieces sets it aside again", () => {
    const setAside = { a: JSON.stringify(editA.pieces) };
    const changedEdit: MomentEdit = { pieces: [{ start: 1, end: 3 }] };
    const editsChanged = { a: changedEdit };
    expect(isSetAside("a", editsChanged, setAside)).toBe(false);
    const editsUndone = { a: editA };
    expect(isSetAside("a", editsUndone, setAside)).toBe(true);
  });

  it("activeCuts keeps new and untouched-by-snapshot edits and leaves input unchanged", () => {
    const edits = { a: editA, b: editB, c: editC };
    const setAside = { a: JSON.stringify(editA.pieces) };
    const editsCopy = { ...edits };
    const setAsideCopy = { ...setAside };

    const active = activeCuts(edits, setAside);
    expect(Object.keys(active).sort()).toEqual(["b", "c"]);
    expect(active.a).toBeUndefined();
    expect(active.b).toBe(editB);
    expect(active.c).toBe(editC);

    expect(edits).toEqual(editsCopy);
    expect(setAside).toEqual(setAsideCopy);
  });
});
