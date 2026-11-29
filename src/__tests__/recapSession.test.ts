import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  loadSession,
  parseSession,
  recordTrailer,
  recordedSource,
  saveSession,
  trailerSource,
  trailersOf,
  type NamedProject,
  type RecapSession,
} from "@/lib/recap/recapSession";

describe("recapSession", () => {
  let store: Map<string, string>;

  beforeEach(() => {
    store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("round trips a session through save and load", () => {
    const session: RecapSession = {
      key: "p1",
      laughs: [
        { id: "l1", clipId: "c1", start: 0, end: 2, score: 0.9 },
        { id: "l2", clipId: "c2", start: 5, end: 7, score: 0.5 },
      ],
      kept: ["l1"],
      edits: { l1: { pieces: [{ start: 0, end: 1 }] } },
      opensWith: "l1",
    };
    saveSession("p1", session);
    expect(loadSession("p1")).toEqual(session);
  });

  it("parseSession returns null for bad input", () => {
    expect(parseSession(null)).toBeNull();
    expect(parseSession("not json")).toBeNull();
    expect(parseSession("42")).toBeNull();
    expect(parseSession('"a string"')).toBeNull();
    expect(parseSession(JSON.stringify({ key: "", laughs: [] }))).toBeNull();
    expect(parseSession(JSON.stringify({ key: 5, laughs: [] }))).toBeNull();
    expect(parseSession(JSON.stringify({ key: "k", laughs: "nope" }))).toBeNull();
  });

  it("parseSession drops invalid laughs and unknown kept/edits/opensWith", () => {
    const raw = JSON.stringify({
      key: "k",
      laughs: [
        { id: "l1", clipId: "c1", start: 0, end: 2, score: 0.9 },
        { id: "l2", clipId: "c2", start: 1, end: 3, score: 0.4 },
        { id: "bad", clipId: "c3", start: 0, end: 2, score: "x" },
        { id: 5, clipId: "c4", start: 0, end: 2, score: 0.1 },
      ],
      kept: ["l1", "ghost", 7],
      edits: {
        l1: { pieces: [{ start: 0, end: 1 }] },
        ghost: { pieces: [{ start: 0, end: 1 }] },
        l2: { pieces: [] },
        bad: { pieces: [{ start: 0, end: 1 }] },
        l1bad: { pieces: [{ start: 2, end: 1 }] },
      },
      opensWith: "ghost",
    });
    const parsed = parseSession(raw);
    expect(parsed).not.toBeNull();
    expect(parsed!.laughs).toEqual([
      { id: "l1", clipId: "c1", start: 0, end: 2, score: 0.9 },
      { id: "l2", clipId: "c2", start: 1, end: 3, score: 0.4 },
    ]);
    expect(parsed!.kept).toEqual(["l1"]);
    expect(parsed!.edits).toEqual({ l1: { pieces: [{ start: 0, end: 1 }] } });
    expect(parsed!.opensWith).toBeNull();
  });

  it("recordTrailer puts newest first without duplicates and records the source", () => {
    recordTrailer("src1", "t1", 100);
    recordTrailer("src1", "t2", 200);
    recordTrailer("src1", "t1", 300);
    const raw = store.get("reelflow.recap.trailers.src1");
    expect(raw).toBeDefined();
    const list = JSON.parse(raw!);
    expect(list).toEqual([
      { id: "t1", madeAt: 300 },
      { id: "t2", madeAt: 200 },
    ]);
    expect(recordedSource("t1")).toBe("src1");
    expect(recordedSource("missing")).toBeNull();
  });

  it("trailerSource finds the source by record", () => {
    const project: NamedProject = { id: "t1", name: "Show trailer" };
    const all: NamedProject[] = [
      { id: "p1", name: "Show" },
      { id: "t1", name: "Show trailer" },
    ];
    expect(trailerSource(project, all, "p1")).toEqual({ id: "p1", name: "Show" });
  });

  it("trailerSource finds the source by name", () => {
    const project: NamedProject = { id: "t1", name: "Show trailer" };
    const all: NamedProject[] = [
      { id: "p1", name: "Show" },
      { id: "t1", name: "Show trailer" },
    ];
    expect(trailerSource(project, all, null)).toEqual({ id: "p1", name: "Show" });
  });

  it("trailerSource returns null when two projects share the base name", () => {
    const project: NamedProject = { id: "t1", name: "Show trailer" };
    const all: NamedProject[] = [
      { id: "p1", name: "Show" },
      { id: "p2", name: "Show" },
      { id: "t1", name: "Show trailer" },
    ];
    expect(trailerSource(project, all, null)).toBeNull();
  });

  it("trailersOf orders by newest madeAt and leaves out deleted trailers", () => {
    const source: NamedProject = { id: "p1", name: "Show" };
    const all: NamedProject[] = [
      { id: "p1", name: "Show" },
      { id: "t1", name: "Show trailer" },
      { id: "t2", name: "Show trailer 2" },
    ];
    const recorded = [
      { id: "t1", madeAt: 100 },
      { id: "t2", madeAt: 200 },
      { id: "gone", madeAt: 300 },
    ];
    expect(trailersOf(source, all, recorded)).toEqual([
      { id: "t2", name: "Show trailer 2", madeAt: 200 },
      { id: "t1", name: "Show trailer", madeAt: 100 },
    ]);
  });

  it("trailersOf adds the name fallback when the source name is unique", () => {
    const source: NamedProject = { id: "p1", name: "Show" };
    const all: NamedProject[] = [
      { id: "p1", name: "Show" },
      { id: "t1", name: "Show trailer" },
    ];
    expect(trailersOf(source, all, [])).toEqual([
      { id: "t1", name: "Show trailer", madeAt: null },
    ]);
  });

  it("trailersOf switches off the name fallback when the source name is not unique", () => {
    const source: NamedProject = { id: "p1", name: "Show" };
    const all: NamedProject[] = [
      { id: "p1", name: "Show" },
      { id: "p2", name: "Show" },
      { id: "t1", name: "Show trailer" },
    ];
    expect(trailersOf(source, all, [])).toEqual([]);
  });
});
