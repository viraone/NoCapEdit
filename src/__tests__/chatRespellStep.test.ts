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

  it("accepts different word counts", () => {
    const result = planCaptions(project, {
      type: "respell",
      from: "purified",
      to: "Purrified Air",
    });
    expect(result).not.toBeNull();
    expect(result).toHaveProperty("change");
    const change = (result as { change: { type: string; summary: string; from: string; to: string } }).change;
    expect(change.type).toBe("respell");
    expect(change.from).toBe("purified");
    expect(change.to).toBe("Purrified Air");
    expect(change.summary).toBe('Spell "Purrified Air" (not "purified") everywhere in the captions');
  });

  it("fix_spelling is the same request", () => {
    const result = planCaptions(project, {
      type: "fix_spelling",
      from: "purified air",
      to: "Purrified Air",
    });
    expect(result).not.toBeNull();
    expect(result).toHaveProperty("change");
    const change = (result as { change: { type: string } }).change;
    expect(change.type).toBe("respell");
  });

  it("remember is carried", () => {
    const withRemember = planCaptions(project, {
      type: "fix_spelling",
      from: "purified",
      to: "Purrified Air",
      remember: true,
    });
    expect(withRemember).not.toBeNull();
    expect(withRemember).toHaveProperty("change");
    const change = (withRemember as { change: { remember?: boolean; summary: string } }).change;
    expect(change.remember).toBe(true);
    expect(change.summary).toBe('Spell "Purrified Air" (not "purified") everywhere in the captions, and remember it for every video');

    const withoutRemember = planCaptions(project, {
      type: "fix_spelling",
      from: "purified",
      to: "Purrified Air",
    });
    expect(withoutRemember).not.toBeNull();
    expect(withoutRemember).toHaveProperty("change");
    const change2 = (withoutRemember as { change: Record<string, unknown> }).change;
    expect("remember" in change2).toBe(false);
  });

  it("refuses empty sides", () => {
    const result = planCaptions(project, {
      type: "fix_spelling",
      from: "  ",
      to: "Purrified Air",
    });
    expect(result).toEqual({
      refused: "Say the wrong spelling and the right one.",
    });
  });

  it("refuses the same spelling", () => {
    const result = planCaptions(project, {
      type: "fix_spelling",
      from: "Air",
      to: "Air",
    });
    expect(result).toEqual({
      refused: "Both spellings are the same.",
    });
  });

  it("says so when no caption has it", () => {
    const withCues = {
      cues: [{ id: "c1", start: 0, end: 1, text: "the clean filter" }],
    } as unknown as VideoProject;
    const result = planCaptions(withCues, {
      type: "fix_spelling",
      from: "purified",
      to: "Purrified Air",
    });
    expect(result).toEqual({
      refused: 'No caption has the spelling "purified", so there is nothing to change.',
    });

    const remembered = planCaptions(withCues, {
      type: "fix_spelling",
      from: "purified",
      to: "Purrified Air",
      remember: true,
    });
    expect(remembered).not.toBeNull();
    expect(remembered).toHaveProperty("change");
  });

  it("no doubled word on apply", () => {
    const draft = {
      cues: [
        { id: "c1", start: 0, end: 1, text: "the purified" },
        { id: "c2", start: 1, end: 2, text: "air filter." },
      ],
    } as unknown as VideoProject;

    const ok = applyCaptions(draft, {
      type: "respell",
      summary: "s",
      from: "purified",
      to: "Purrified Air",
    });
    expect(ok).toBe(true);
    expect(draft.cues[0].text).toBe("the Purrified");
    expect(draft.cues[1].text).toBe("Air filter.");
  });

  it("apply returns false when nothing matches", () => {
    const draft = {
      cues: [
        { id: "c1", start: 0, end: 1, text: "the purified" },
        { id: "c2", start: 1, end: 2, text: "air filter." },
      ],
    } as unknown as VideoProject;

    const ok = applyCaptions(draft, {
      type: "respell",
      summary: "s",
      from: "zebra",
      to: "Zebra",
    });
    expect(ok).toBe(false);
    expect(draft.cues[0].text).toBe("the purified");
    expect(draft.cues[1].text).toBe("air filter.");
  });

  it("a number written in two pieces", () => {
    const draft = {
      cues: [{ id: "c1", start: 0, end: 1, text: "ppm at 1 .47." }],
    } as unknown as VideoProject;

    const ok = applyCaptions(draft, {
      type: "respell",
      summary: "s",
      from: "1.47",
      to: "1:47",
    });
    expect(ok).toBe(true);
    expect(draft.cues[0].text).toBe("ppm at 1:47.");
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
