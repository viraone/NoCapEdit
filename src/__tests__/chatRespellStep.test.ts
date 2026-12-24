import { describe, it, expect } from "vitest";
import type { VideoProject } from "@/lib/models/project";
import { planCaptions, applyCaptions } from "@/lib/chat/areas/captionsArea";

const project = { cues: [] } as unknown as VideoProject;

describe("respell caption step", () => {
  it("accepts a respell request with no captions and returns the change", () => {
    const result = planCaptions(project, {
      type: "respell",
      from: "purified air",
      to: "Purrified Air",
    });
    expect(result).not.toBeNull();
    expect(result).toHaveProperty("change");
    const change = (result as { change: { type: string; summary: string; from: string; to: string } }).change;
    expect(change.type).toBe("respell");
    expect(change.from).toBe("purified air");
    expect(change.to).toBe("Purrified Air");
    expect(change.summary).toBe('Spell "Purrified Air" (not "purified air") everywhere in the captions');
  });

  it("refuses when word counts differ", () => {
    const result = planCaptions(project, {
      type: "respell",
      from: "purified air",
      to: "Purrified",
    });
    expect(result).toEqual({
      refused: "Say the wrong and the right spelling, with the same number of words.",
    });
  });

  it("applyCaptions respells cue text", () => {
    const draft = {
      cues: [
        {
          id: "a",
          start: 0,
          end: 1,
          text: "the purified air.",
          words: [
            { text: "the" },
            { text: "purified" },
            { text: "air." },
          ],
        },
      ],
    } as unknown as VideoProject;

    const ok = applyCaptions(draft, {
      type: "respell",
      summary: 'Spell "Purrified Air" (not "purified air") everywhere in the captions',
      from: "purified air",
      to: "Purrified Air",
    });
    expect(ok).toBe(true);
    expect(draft.cues[0].text).toBe("the Purrified Air.");
  });
});
