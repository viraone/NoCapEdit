import { describe, it, expect } from "vitest";
import { planChanges } from "@/lib/chat/planChanges";
import { createProject, createClip } from "@/lib/models/project";
import type { CaptionCue } from "@/lib/models/project";

describe("planChanges with quoted keep_time", () => {
  it("returns a change whose summary contains 'cut on the words you quoted'", () => {
    const p = createProject({ name: "t" });
    const clip = {
      ...createClip({ assetId: "a", name: "A", duration: 100, width: 1920, height: 1080, hasAudio: true }),
      id: "A",
    };
    p.clips = [clip];

    const cues: CaptionCue[] = [];
    const words = "so this is a bag of carbon from your litter box. more".split(" ");
    for (let i = 0; i < words.length; i++) {
      cues.push({
        id: `cue-${i}`,
        text: words[i],
        start: 30 + i,
        end: 30.8 + i,
      });
    }
    p.cues = cues;

    const result = planChanges(p, [
      {
        type: "keep_time",
        keep: [
          {
            from: "0:28",
            to: "0:50",
            quote: "This is a bag of carbon from your litter box.",
          },
        ],
      },
    ]);

    expect(result.changes).toHaveLength(1);
    expect(result.changes[0].summary).toContain("cut on the words you quoted");
  });
});
