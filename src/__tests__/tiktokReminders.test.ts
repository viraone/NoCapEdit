import { describe, it, expect } from "vitest";
import {
  REMINDERS,
  footageKey,
  tickedFor,
  setTick,
  unticked,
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
    const result = setTick(p, "consent", true, storage);
    expect(result).toEqual(["consent"]);
    expect(tickedFor(p, storage)).toEqual(["consent"]);
  });

  it("keeps REMINDERS order", () => {
    const storage = fakeStorage();
    const p = projectWithClips(["a"]);
    setTick(p, "disclose", true, storage);
    const result = setTick(p, "consent", true, storage);
    expect(result).toEqual(["consent", "disclose"]);
  });

  it("unticks", () => {
    const storage = fakeStorage();
    const p = projectWithClips(["a"]);
    setTick(p, "consent", true, storage);
    const result = setTick(p, "consent", false, storage);
    expect(result).toEqual([]);
    expect(tickedFor(p, storage)).toEqual([]);
  });

  it("a second project is separate", () => {
    const storage = fakeStorage();
    const p1 = projectWithClips(["a"]);
    const p2 = projectWithClips(["b"]);
    setTick(p1, "consent", true, storage);
    expect(tickedFor(p2, storage)).toEqual([]);
  });

  it("changing the clips' assetId empties the ticks", () => {
    const storage = fakeStorage();
    const p = projectWithClips(["a"]);
    setTick(p, "consent", true, storage);
    p.clips[0].assetId = "b";
    expect(tickedFor(p, storage)).toEqual([]);
  });

  it("adding a text overlay keeps them", () => {
    const storage = fakeStorage();
    const p = projectWithClips(["a"]);
    setTick(p, "consent", true, storage);
    p.overlays.push(createTextOverlay("title", 0, 2));
    expect(tickedFor(p, storage)).toEqual(["consent"]);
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
  it("counts remaining", () => {
    expect(unticked([])).toBe(REMINDERS.length);
    expect(unticked(["consent"])).toBe(REMINDERS.length - 1);
    const all: ReminderId[] = REMINDERS.map((r) => r.id);
    expect(unticked(all)).toBe(0);
  });
});

describe("new reminders", () => {
  it("realVoice reminder text is present", () => {
    const r = REMINDERS.find((x) => x.id === "realVoice");
    expect(r).toBeDefined();
    expect(r!.text).toBe("Use your real voice. No AI voice or text-to-speech.");
  });

  it("smellProof reminder text is present", () => {
    const r = REMINDERS.find((x) => x.id === "smellProof");
    expect(r).toBeDefined();
    expect(r!.text).toBe("Smell can't be seen: don't use a before/after as proof the smell is gone.");
  });

  it("creditReviewer reminder text is present", () => {
    const r = REMINDERS.find((x) => x.id === "creditReviewer");
    expect(r).toBeDefined();
    expect(r!.text).toBe('Credit the reviewer on screen, for example "Review: All About Cats".');
  });

  it("paidReviewer reminder text is present", () => {
    const r = REMINDERS.find((x) => x.id === "paidReviewer");
    expect(r).toBeDefined();
    expect(r!.text).toBe("Say in the caption if the reviewer was paid or gifted.");
  });

  it("priceCurrent reminder text is present", () => {
    const r = REMINDERS.find((x) => x.id === "priceCurrent");
    expect(r).toBeDefined();
    expect(r!.text).toBe("Check the price and guarantee are current before they appear in the video.");
  });

  it("existing reminders still present", () => {
    expect(REMINDERS.find((x) => x.id === "consent")).toBeDefined();
    expect(REMINDERS.find((x) => x.id === "rights")).toBeDefined();
    expect(REMINDERS.find((x) => x.id === "gift")).toBeDefined();
    expect(REMINDERS.find((x) => x.id === "disclose")).toBeDefined();
  });

  it("new reminders can be ticked and read back", () => {
    const storage = fakeStorage();
    const p = projectWithClips(["a"]);
    const result = setTick(p, "realVoice", true, storage);
    expect(result).toEqual(["realVoice"]);
    expect(tickedFor(p, storage)).toEqual(["realVoice"]);
  });

  it("all new reminders tick together in REMINDERS order", () => {
    const storage = fakeStorage();
    const p = projectWithClips(["a"]);
    setTick(p, "priceCurrent", true, storage);
    setTick(p, "realVoice", true, storage);
    setTick(p, "smellProof", true, storage);
    setTick(p, "creditReviewer", true, storage);
    setTick(p, "paidReviewer", true, storage);
    const result = tickedFor(p, storage);
    expect(result).toEqual(["realVoice", "smellProof", "creditReviewer", "paidReviewer", "priceCurrent"]);
  });
});
