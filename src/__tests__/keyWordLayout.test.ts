import { describe, it, expect } from "vitest";
import { layoutWords, resolveCaptionStyle } from "@/lib/captions/renderer";
import { KEY_WORD_SCALE } from "@/lib/captions/keyWord";
import { createProject } from "@/lib/models/project";

const fakeCtx = {
  font: "",
  measureText: (t: string) => ({ width: t.length * 10 }),
} as unknown as Parameters<typeof layoutWords>[0];

const project = createProject({ name: "t" });
const frame = { width: 1920, height: 1080 };
const rs = resolveCaptionStyle(project.subtitleStyle, frame);
const anchor = { x: 960, y: 540 };
const tokens = ["hello", "world", "again"];

describe("layoutWords key word", () => {
  it("scales the key word width and leaves others unchanged", () => {
    const plain = layoutWords(fakeCtx, tokens, rs, anchor);
    const keyed = layoutWords(fakeCtx, tokens, rs, anchor, 1);

    const plainW = plain.lines.flatMap((l) => l.words).find((w) => w.index === 1)!.w;
    const keyedW = keyed.lines.flatMap((l) => l.words).find((w) => w.index === 1)!.w;
    expect(keyedW).toBeCloseTo(plainW * KEY_WORD_SCALE);

    const plainOther = plain.lines.flatMap((l) => l.words).find((w) => w.index === 0)!.w;
    const keyedOther = keyed.lines.flatMap((l) => l.words).find((w) => w.index === 0)!.w;
    expect(keyedOther).toBe(plainOther);
  });
});
