import { describe, it, expect } from "vitest";
import { planWholeEdit } from "@/lib/chat/wholeEdit";
import { createProject, createClip } from "@/lib/models/project";

function makeProjectWithCues(cues: { id: string; start: number; end: number; text: string }[]) {
  const p = createProject({ name: "t" });
  const clip = {
    ...createClip({
      assetId: "a",
      name: "A",
      duration: 100,
      width: 1920,
      height: 1080,
      hasAudio: true,
    }),
    id: "A",
  };
  p.clips = [clip];
  p.cues = cues;
  return p;
}

function makeProjectNoCues() {
  return makeProjectWithCues([]);
}

describe("a spelling fix in a plan", () => {
  it("waits for captions when there are none", () => {
    const p = makeProjectNoCues();
    const plan = planWholeEdit(
      p,
      [{ type: "fix_spelling", from: "purified", to: "Purrified Air" }],
      {},
    );

    expect(plan.refused).toEqual([]);

    const makeCaptionsStep = plan.steps.find(
      (s) => s.kind === "change" && s.change.type === "make_captions",
    );
    expect(makeCaptionsStep).toBeDefined();

    const spellingStep = plan.steps.find(
      (s) => s.kind === "deferred" && s.type === "fix_spelling",
    );
    expect(spellingStep).toBeDefined();

    const mcIndex = plan.steps.indexOf(makeCaptionsStep!);
    const spellIndex = plan.steps.indexOf(spellingStep!);
    expect(mcIndex).toBeLessThan(spellIndex);

    expect(spellingStep!.summary).toBe(
      'Spell "Purrified Air" (not "purified") everywhere in the captions',
    );
  });

  it("respell waits the same way", () => {
    const p = makeProjectNoCues();
    const plan = planWholeEdit(
      p,
      [{ type: "respell", from: "1.47", to: "1:47" }],
      {},
    );

    const makeCaptionsStep = plan.steps.find(
      (s) => s.kind === "change" && s.change.type === "make_captions",
    );
    expect(makeCaptionsStep).toBeDefined();

    const spellingStep = plan.steps.find(
      (s) => s.kind === "deferred" && s.type === "respell",
    );
    expect(spellingStep).toBeDefined();

    const mcIndex = plan.steps.indexOf(makeCaptionsStep!);
    const spellIndex = plan.steps.indexOf(spellingStep!);
    expect(mcIndex).toBeLessThan(spellIndex);

    expect(spellingStep!.summary).toBe(
      'Spell "1:47" (not "1.47") everywhere in the captions',
    );
  });

  it("remember shows on the card", () => {
    const p = makeProjectNoCues();
    const plan = planWholeEdit(
      p,
      [{ type: "fix_spelling", from: "purified", to: "Purrified Air", remember: true }],
      {},
    );

    const spellingStep = plan.steps.find(
      (s) => s.kind === "deferred" && s.type === "fix_spelling",
    );
    expect(spellingStep).toBeDefined();

    expect(spellingStep!.summary).toBe(
      'Spell "Purrified Air" (not "purified") everywhere in the captions, and remember it for every video',
    );
  });

  it("three fixes are three steps", () => {
    const p = makeProjectNoCues();
    const plan = planWholeEdit(
      p,
      [
        { type: "fix_spelling", from: "purified", to: "Purrified Air" },
        { type: "fix_spelling", from: "1.47", to: "1:47" },
        { type: "fix_spelling", from: "1.57", to: "1:57" },
      ],
      {},
    );

    const spellingSteps = plan.steps.filter(
      (s) => s.kind === "deferred" && (s.type === "fix_spelling" || s.type === "respell"),
    );
    expect(spellingSteps.length).toBe(3);

    expect(spellingSteps[0].summary).toBe(
      'Spell "Purrified Air" (not "purified") everywhere in the captions',
    );
    expect(spellingSteps[1].summary).toBe(
      'Spell "1:47" (not "1.47") everywhere in the captions',
    );
    expect(spellingSteps[2].summary).toBe(
      'Spell "1:57" (not "1.57") everywhere in the captions',
    );

    const makeCaptionsSteps = plan.steps.filter(
      (s) => s.kind === "change" && s.change.type === "make_captions",
    );
    expect(makeCaptionsSteps.length).toBe(1);
  });

  it("an empty side is refused", () => {
    const p = makeProjectNoCues();
    const plan = planWholeEdit(
      p,
      [{ type: "fix_spelling", from: "", to: "x" }],
      {},
    );

    expect(plan.refused).toContain(
      "Say the wrong spelling and the right one.",
    );

    const spellingStep = plan.steps.find(
      (s) => s.kind === "deferred" && (s.type === "fix_spelling" || s.type === "respell"),
    );
    expect(spellingStep).toBeUndefined();
  });

  it("with captions it is planned at once", () => {
    const p = makeProjectWithCues([
      { id: "c1", start: 0, end: 1, text: "the purified" },
      { id: "c2", start: 1, end: 2, text: "air filter" },
    ]);
    const plan = planWholeEdit(
      p,
      [{ type: "fix_spelling", from: "purified", to: "Purrified Air" }],
      {},
    );

    const spellingStep = plan.steps.find(
      (s) => s.kind === "change" && s.change.type === "respell",
    );
    expect(spellingStep).toBeDefined();
    expect(spellingStep!.raw.from).toBe("purified");
    expect(spellingStep!.raw.to).toBe("Purrified Air");

    const makeCaptionsStep = plan.steps.find(
      (s) => s.kind === "change" && s.change.type === "make_captions",
    );
    expect(makeCaptionsStep).toBeUndefined();

    expect(plan.refused).toEqual([]);
  });

  it("with captions that do not have the word it says so", () => {
    const p = makeProjectWithCues([
      { id: "c1", start: 0, end: 1, text: "the purified" },
      { id: "c2", start: 1, end: 2, text: "air filter" },
    ]);
    const plan = planWholeEdit(
      p,
      [{ type: "fix_spelling", from: "zebra", to: "Zebra" }],
      {},
    );

    expect(plan.refused).toContain(
      'No caption has the spelling "zebra", so there is nothing to change.',
    );
  });
});
