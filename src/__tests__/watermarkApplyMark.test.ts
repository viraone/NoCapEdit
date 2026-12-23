import { describe, expect, it } from "vitest";
import type { VideoProject } from "@/lib/models/project";
import { swapToCleaned, swapToOriginal } from "@/lib/watermark/applyMark";

const box = { x: 10, y: 20, w: 30, h: 40 };

function makeDraft(clip: Record<string, unknown>): VideoProject {
  return { id: "p", clips: [clip] } as unknown as VideoProject;
}

function makeDraftMulti(clips: Record<string, unknown>[]): VideoProject {
  return { id: "p", clips } as unknown as VideoProject;
}

describe("swapToCleaned", () => {
  it("sets assetId and markFix", () => {
    const draft = makeDraft({ id: "c1", assetId: "a1" });
    const ok = swapToCleaned(draft, "c1", "a1", "a2", box);
    expect(ok).toBe(true);
    const clip = draft.clips[0] as {
      assetId: string;
      markFix: { from: string; box: typeof box } | null;
    };
    expect(clip.assetId).toBe("a2");
    expect(clip.markFix).toEqual({ from: "a1", box });
  });

  it("keeps the first original on a second removal", () => {
    const draft = makeDraft({
      id: "c1",
      assetId: "a2",
      markFix: { from: "a1", box },
    });
    const ok = swapToCleaned(draft, "c1", "a2", "a3", box);
    expect(ok).toBe(true);
    const clip = draft.clips[0] as {
      assetId: string;
      markFix: { from: string } | null;
    };
    expect(clip.assetId).toBe("a3");
    expect(clip.markFix?.from).toBe("a1");
  });

  it("returns false and changes nothing on wrong source asset", () => {
    const draft = makeDraft({ id: "c1", assetId: "a1" });
    const ok = swapToCleaned(draft, "c1", "other", "a2", box);
    expect(ok).toBe(false);
    const clip = draft.clips[0] as {
      assetId: string;
      markFix?: unknown;
    };
    expect(clip.assetId).toBe("a1");
    expect(clip.markFix).toBeUndefined();
  });

  it("returns false for unknown clip", () => {
    const draft = makeDraft({ id: "c1", assetId: "a1" });
    const ok = swapToCleaned(draft, "missing", "a1", "a2", box);
    expect(ok).toBe(false);
  });
});

describe("swapToOriginal", () => {
  it("returns the original id and restores the clip", () => {
    const draft = makeDraft({
      id: "c1",
      assetId: "a2",
      markFix: { from: "a1", box },
    });
    const from = swapToOriginal(draft, "c1");
    expect(from).toBe("a1");
    const clip = draft.clips[0] as {
      assetId: string;
      markFix: unknown;
    };
    expect(clip.assetId).toBe("a1");
    expect(clip.markFix).toBeNull();
  });

  it("returns null when there is no markFix", () => {
    const draft = makeDraft({ id: "c1", assetId: "a1" });
    const from = swapToOriginal(draft, "c1");
    expect(from).toBeNull();
  });
});

describe("multi-clip swap", () => {
  it("swaps every clip of the same asset and restores them all", () => {
    const draft = makeDraftMulti([
      { id: "c1", assetId: "a1" },
      { id: "c2", assetId: "a1" },
      { id: "c3", assetId: "b1" },
    ]);
    const ok = swapToCleaned(draft, "c1", "a1", "a2", box);
    expect(ok).toBe(true);
    const c1 = draft.clips[0] as {
      assetId: string;
      markFix: { from: string; box: typeof box } | null;
    };
    const c2 = draft.clips[1] as {
      assetId: string;
      markFix: { from: string; box: typeof box } | null;
    };
    const c3 = draft.clips[2] as {
      assetId: string;
      markFix?: unknown;
    };
    expect(c1.assetId).toBe("a2");
    expect(c1.markFix).toEqual({ from: "a1", box });
    expect(c2.assetId).toBe("a2");
    expect(c2.markFix).toEqual({ from: "a1", box });
    expect(c3.assetId).toBe("b1");
    expect(c3.markFix).toBeUndefined();

    const from = swapToOriginal(draft, "c2");
    expect(from).toBe("a1");
    expect(c1.assetId).toBe("a1");
    expect(c1.markFix).toBeNull();
    expect(c2.assetId).toBe("a1");
    expect(c2.markFix).toBeNull();
    expect(c3.assetId).toBe("b1");
    expect(c3.markFix).toBeUndefined();
  });
});
