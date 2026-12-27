import { describe, it, expect } from "vitest";
import {
  REMINDERS,
  footageKey,
  tickedFor,
  setTick,
  unticked,
  visibleReminders,
  type ReminderId,
} from "@/lib/coach/tiktokReminders";
import { createProject, createClip, createTextOverlay, type VideoProject } from "@/lib/models/project";

function fakeStorage(initial: Record<string, string> = {}): Pick<Storage, "getItem" | "setItem"> {
  const data: Record<string, string> = { ...initial };
  return {
    getItem: (k: string) => (k in data ? data[k] : null),
    setItem: (k: string, v: string) => {
      data[k] = v;
    },
  };
}

function projectWithClips(assetIds: string[]): VideoProject {
  const p = createProject();
  p.clips = assetIds.map((id, i) =>
    createClip({ assetId: id, name: `c${i}`, duration: 5, width: 1080, height: 1920, hasAudio: true }),
  );
  return p;
}

describe("footageKey", () => {
  it("is stable across moving, trimming, splitting and adding text", () => {
    const p = projectWithClips(["a", "b"]);
    const before = footageKey(p);
    p.clips[0].inPoint = 1;
    p.clips[0].outPoint = 3;
    p.clips[0].pan = { x: 0.2, y: 0.1 };
    p.clips.push({ ...p.clips[0], id: "split", inPoint: 3, outPoint: 5 });
    p.overlays.push(createTextOverlay("title", 0, 2));
    expect(footageKey(p)).toBe(before);
  });

  it("changes when a media file is swapped", () => {
    const p = projectWithClips(["a", "b"]);
    const before = footageKey(p);
    p.clips[0].assetId = "c";
    expect(footageKey(p)).not.toBe(before);
  });

  it("includes image overlays", () => {
    const p = projectWithClips(["a"]);
    const before = footageKey(p);
    p.overlays.push({
      id: "img1",
      kind: "image",
      assetId: "img",
      name: "i",
      start: 0,
      end: 1,
      x: 0.5,
      y: 0.5,
      width: 0.5,
      aspect: 1,
      opacity: 1,
      rotation: 0,
    });
    expect(footageKey(p)).not.toBe(before);
  });
});

describe("tickedFor / setTick", () => {
  it("ticks and reads back", () => {
    const storage = fakeStorage();
    const p = projectWithClips(["a"]);
    const result = setTick(p, "rights", true, storage);
    expect(result).toEqual(["rights"]);
    expect(tickedFor(p, storage)).toEqual(["rights"]);
  });

  it("keeps REMINDERS order", () => {
    const storage = fakeStorage();
    const p = projectWithClips(["a"]);
    setTick(p, "disclose", true, storage);
    const result = setTick(p, "rights", true, storage);
    expect(result).toEqual(["rights", "disclose"]);
  });

  it("unticks", () => {
    const storage = fakeStorage();
    const p = projectWithClips(["a"]);
    setTick(p, "rights", true, storage);
    const result = setTick(p, "rights", false, storage);
    expect(result).toEqual([]);
    expect(tickedFor(p, storage)).toEqual([]);
  });

  it("a second project is separate", () => {
    const storage = fakeStorage();
    const p1 = projectWithClips(["a"]);
    const p2 = projectWithClips(["b"]);
    setTick(p1, "rights", true, storage);
    expect(tickedFor(p2, storage)).toEqual([]);
  });

  it("changing the clips' assetId empties the ticks", () => {
    const storage = fakeStorage();
    const p = projectWithClips(["a"]);
    setTick(p, "rights", true, storage);
    p.clips[0].assetId = "b";
    expect(tickedFor(p, storage)).toEqual([]);
  });

  it("adding a text overlay keeps them", () => {
    const storage = fakeStorage();
    const p = projectWithClips(["a"]);
    setTick(p, "rights", true, storage);
    p.overlays.push(createTextOverlay("title", 0, 2));
    expect(tickedFor(p, storage)).toEqual(["rights"]);
  });

  it("broken JSON gives []", () => {
    const storage = fakeStorage({ "reelflow.tiktokReminders": "{not json" });
    const p = projectWithClips(["a"]);
    expect(tickedFor(p, storage)).toEqual([]);
  });

  it("missing data gives []", () => {
    const storage = fakeStorage();
    const p = projectWithClips(["a"]);
    expect(tickedFor(p, storage)).toEqual([]);
  });
});

describe("unticked", () => {
  it("default / speaker = null", () => {
    expect(unticked([])).toBe(4);
    expect(unticked(["rights"])).toBe(3);
    expect(unticked(["rights", "claims", "disclose"])).toBe(1);
    expect(unticked(["rights", "claims", "disclose", "reviewCredit"])).toBe(0);
  });

  it("speaker = review", () => {
    expect(unticked([], "review")).toBe(4);
    expect(unticked(["rights"], "review")).toBe(3);
    expect(unticked(["rights", "claims", "disclose"], "review")).toBe(1);
    expect(unticked(["rights", "claims", "disclose", "reviewCredit"], "review")).toBe(0);
  });

  it("speaker = me", () => {
    expect(unticked([], "me")).toBe(3);
    expect(unticked(["rights", "claims", "disclose"], "me")).toBe(0);
  });
});

describe("visibleReminders", () => {
  it("default / speaker = null returns 4 items including reviewCredit", () => {
    const items = visibleReminders();
    expect(items.length).toBe(4);
    expect(items.find((r) => r.id === "reviewCredit")).toBeDefined();
  });

  it("speaker = null returns 4 items including reviewCredit", () => {
    const items = visibleReminders(null);
    expect(items.length).toBe(4);
    expect(items.find((r) => r.id === "reviewCredit")).toBeDefined();
  });

  it("speaker = review returns 4 items including reviewCredit", () => {
    const items = visibleReminders("review");
    expect(items.length).toBe(4);
    expect(items.find((r) => r.id === "reviewCredit")).toBeDefined();
  });

  it("speaker = me returns 3 items, no reviewCredit", () => {
    const items = visibleReminders("me");
    expect(items.length).toBe(3);
    expect(items.find((r) => r.id === "reviewCredit")).toBeUndefined();
  });
});
