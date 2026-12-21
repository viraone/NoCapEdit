import { describe, expect, it } from "vitest";
import { createProject, createClip, createTextOverlay, createImageOverlay } from "@/lib/models/project";
import {
  POINTER_MEMORY_MS,
  pointFromOverlay,
  pointFromCue,
  pointFromClip,
  pointFromTime,
  activePointer,
  pointerChipLabel,
  pointerFacts,
  needsPointer,
  applyPointerToRaw,
} from "@/lib/chat/pointer";
import { askedToPost, guardOutbound } from "@/lib/chat/outboundGuard";
import { planWholeEdit } from "@/lib/chat/wholeEdit";
import { chatMessages } from "../../desktop/lib/reelChat.mjs";

function makeClip(id: string, duration: number) {
  return {
    ...createClip({ assetId: "a", name: id, duration, width: 1920, height: 1080, hasAudio: true }),
    id,
  };
}

function makeProject() {
  const p = createProject({ name: "t" });
  p.clips = [makeClip("A", 10), makeClip("B", 15)];
  const textOv = createTextOverlay("title", 1, 5);
  textOv.text = "WATCH THIS";
  const imgOv = createImageOverlay({ assetId: "img1", name: "logo.png", aspect: 1 }, 2, 6);
  p.overlays = [textOv, imgOv];
  p.cues = [{ id: "c1", text: "Hello world", start: 2, end: 4 }];
  return p;
}

describe("pointer facts", () => {
  const project = makeProject();

  it("pointFromOverlay text", () => {
    const textOv = project.overlays.find((o) => o.kind === "text");
    expect(textOv).toBeDefined();
    const target = pointFromOverlay(project, textOv!.id);
    expect(target).not.toBeNull();
    if (!target) return;
    expect(target.kind).toBe("text");
    if (target.kind === "text") {
      expect(target.ref).toBe("T1");
    }
    expect(pointerChipLabel(target)).toContain('this title "WATCH THIS"');
    const facts = pointerFacts(target);
    expect(facts).toContain("Kind: text title");
    expect(facts).toContain("Reference: T1");
    expect(facts).toContain("Id:");
    expect(facts).toContain('Words: "WATCH THIS"');
    expect(facts).toContain("Position:");
  });

  it("pointFromOverlay image", () => {
    const imgOv = project.overlays.find((o) => o.kind === "image");
    expect(imgOv).toBeDefined();
    const target = pointFromOverlay(project, imgOv!.id);
    expect(target).not.toBeNull();
    if (!target) return;
    expect(target.kind).toBe("picture");
    if (target.kind === "picture") {
      expect(target.ref).toBe("P1");
    }
    expect(pointerChipLabel(target)).toContain("this picture");
    const facts = pointerFacts(target);
    expect(facts).toContain("Kind: picture sticker");
    expect(facts).toContain("Reference: P1");
  });

  it("pointFromCue", () => {
    const cue = project.cues[0];
    const target = pointFromCue(project, cue.id);
    expect(target).not.toBeNull();
    if (!target) return;
    expect(target.kind).toBe("caption");
    expect(pointerChipLabel(target)).toContain("this caption");
    const facts = pointerFacts(target);
    expect(facts).toContain("Kind: caption");
    expect(facts).toContain('Words: "Hello world"');
  });

  it("pointFromClip", () => {
    const clip = project.clips[1];
    const target = pointFromClip(project, clip.id);
    expect(target).not.toBeNull();
    if (!target) return;
    expect(target.kind).toBe("clip");
    if (target.kind === "clip") {
      expect(target.piece).toBe(2);
    }
    expect(pointerChipLabel(target)).toBe("piece 2");
    const facts = pointerFacts(target);
    expect(facts).toContain("Kind: video clip");
    expect(facts).toContain("Piece: 2");
  });

  it("pointFromTime", () => {
    const target = pointFromTime(12.4);
    expect(target.kind).toBe("time");
    expect(pointerChipLabel(target)).toBe("0:12.4");
    const facts = pointerFacts(target);
    expect(facts).toContain("Kind: exact time on the timeline");
    expect(facts).toContain("0:12.4");
  });
});

describe("activePointer memory", () => {
  const projectId = "proj1";
  const target = { kind: "time" as const, time: 10 };

  it("unpinned active within 5s, expired after", () => {
    const record = { projectId, target, at: 1000, pinned: false };
    expect(activePointer(record, projectId, 1000 + POINTER_MEMORY_MS)).not.toBeNull();
    expect(activePointer(record, projectId, 1000 + POINTER_MEMORY_MS + 1)).toBeNull();
  });

  it("pinned stays active", () => {
    const record = { projectId, target, at: 1000, pinned: true };
    expect(activePointer(record, projectId, 60000)).not.toBeNull();
  });

  it("different projectId returns null", () => {
    const record = { projectId, target, at: 1000, pinned: false };
    expect(activePointer(record, "other", 1000)).toBeNull();
  });
});

describe("needsPointer and applyPointerToRaw", () => {
  it("needsPointer true cases", () => {
    expect(needsPointer("make this red")).toBe(true);
    expect(needsPointer("make this bigger")).toBe(true);
    expect(needsPointer("move that text up")).toBe(true);
    expect(needsPointer("cut from here")).toBe(true);
    expect(needsPointer("split here")).toBe(true);
    expect(needsPointer("delete this")).toBe(true);
  });

  it("needsPointer false cases", () => {
    expect(needsPointer("make this a 30-second TikTok")).toBe(false);
    expect(needsPointer("turn this into a Reel with captions")).toBe(false);
    expect(needsPointer("make the captions bigger")).toBe(false);
    expect(needsPointer("what is this video about?")).toBe(false);
  });

  it("applyPointerToRaw text pointer", () => {
    const target = { kind: "text" as const, id: "t1", ref: "T1", words: "x", start: 0, end: 1, x: 0, y: 0 };
    const raw1 = [{ type: "text_look", text: "this", color: "red" }];
    const res1 = applyPointerToRaw(raw1, target) as Record<string, unknown>[];
    expect(res1[0].text).toBe("T1");

    const raw2 = [{ type: "delete_text" }];
    const res2 = applyPointerToRaw(raw2, target) as Record<string, unknown>[];
    expect(res2[0].text).toBe("T1");
  });

  it("applyPointerToRaw picture pointer", () => {
    const target = { kind: "picture" as const, id: "p1", ref: "P1", name: "n", start: 0, end: 1, x: 0, y: 0 };
    const raw = [{ type: "picture_look", size: 40 }];
    const res = applyPointerToRaw(raw, target) as Record<string, unknown>[];
    expect(res[0].picture).toBe("P1");
  });

  it("applyPointerToRaw clip pointer", () => {
    const target = { kind: "clip" as const, id: "c1", piece: 2, name: "n", start: 0, end: 1 };
    const raw = [{ type: "zoom_piece", zoom: 1.5 }];
    const res = applyPointerToRaw(raw, target) as Record<string, unknown>[];
    expect(res[0].piece).toBe(2);
  });

  it("applyPointerToRaw time pointer", () => {
    const target = { kind: "time" as const, time: 12.4 };
    const raw1 = [{ type: "split_piece" }];
    const res1 = applyPointerToRaw(raw1, target) as Record<string, unknown>[];
    expect(res1[0].at).toBe("0:12.4");

    const raw2 = [{ type: "cut_start" }];
    const res2 = applyPointerToRaw(raw2, target) as Record<string, unknown>[];
    expect(res2[0].seconds).toBe(12.4);

    const raw3 = [{ type: "cut_time", from: "here", to: "0:15.0" }];
    const res3 = applyPointerToRaw(raw3, target) as Record<string, unknown>[];
    expect(res3[0].from).toBe("0:12.4");
  });
});

describe("spoken post protection", () => {
  it("askedToPost spoken false for vague phrases", () => {
    expect(askedToPost("post it", true)).toBe(false);
    expect(askedToPost("post this to Instagram", true)).toBe(false);
    expect(askedToPost("share it", true)).toBe(false);
  });

  it("guardOutbound refuses spoken post", () => {
    const res1 = guardOutbound([{ type: "post_reel", caption: "" }], "post it", { spoken: true });
    expect(res1.allowed).toEqual([]);
    expect(res1.refused.length).toBe(1);

    const res2 = guardOutbound([{ type: "post_story" }], "post this to Instagram", { spoken: true });
    expect(res2.allowed).toEqual([]);
    expect(res2.refused.length).toBe(1);
  });

  it("askedToPost spoken true for explicit format + now", () => {
    expect(askedToPost("post this as a Reel now", true)).toBe(true);
  });
});

describe("planWholeEdit with pointer and spoken safety", () => {
  const project = makeProject();
  const textOv = project.overlays.find((o) => o.kind === "text")!;
  const textTarget = pointFromOverlay(project, textOv.id)!;
  const clipTarget = pointFromClip(project, project.clips[1].id)!;

  it("text_look with pointer", () => {
    const res = planWholeEdit(project, [{ type: "text_look", text: "this", color: "red" }], { pointer: textTarget });
    expect(res.steps.length).toBe(1);
    expect(res.changes.length).toBe(1);
    const step = res.steps[0];
    expect(step.kind).toBe("change");
    if (step.kind === "change") {
      expect(step.change.type).toBe("text_look");
      expect((step.change as Record<string, unknown>).overlayId).toBe(textOv.id);
      expect(((step.change as Record<string, unknown>).set as Record<string, unknown>).color).toBe("#ff3b30");
    }
  });

  it("zoom_piece with clip pointer", () => {
    const res = planWholeEdit(project, [{ type: "zoom_piece", zoom: 1.5 }], { pointer: clipTarget });
    expect(res.steps.length).toBe(1);
    expect(res.changes.length).toBe(1);
    const step = res.steps[0];
    expect(step.kind).toBe("change");
    if (step.kind === "change") {
      expect(step.change.type).toBe("zoom_piece");
      expect((step.change as Record<string, unknown>).clipIds).toEqual([project.clips[1].id]);
    }
  });

  it("split_piece with time pointer", () => {
    const res = planWholeEdit(project, [{ type: "split_piece" }], { pointer: pointFromTime(12.4) });
    expect(res.steps.length).toBe(1);
    expect(res.changes.length).toBe(1);
    const step = res.steps[0];
    expect(step.kind).toBe("change");
    if (step.kind === "change") {
      expect(step.change.type).toBe("split_piece");
    }
  });

  it("spoken post is refused", () => {
    const res = planWholeEdit(project, [{ type: "post_story" }], { askText: "post this to Instagram", spoken: true });
    expect(res.steps).toEqual([]);
    expect(res.changes).toEqual([]);
    expect(res.refused.length).toBe(1);
  });

  it("chatMessages includes POINTING only when pointed", () => {
    const noPoint = chatMessages({ facts: "Length: 10s", turns: [{ role: "you", text: "hi" }] });
    expect(noPoint[0].content).not.toContain("POINTING:");

    const pointedFacts = "Length: 10s" + pointerFacts(pointFromTime(5));
    const withPoint = chatMessages({ facts: pointedFacts, turns: [{ role: "you", text: "cut here" }] });
    expect(withPoint[0].content).toContain("POINTING:");
  });
});
