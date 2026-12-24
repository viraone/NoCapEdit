import { describe, expect, it } from "vitest";
import { properFence as pageProperFence } from "@/lib/chat/planFence";
import { properFence as desktopProperFence } from "../../desktop/lib/planFence.mjs";

const fence = "`".repeat(3);

describe("desktop planFence agreement with page planFence", () => {
  const replies = [
    `Here is the plan:\n\`changes\n[{"type":"cut_fillers"}]\n\`\nDone.`,
    `Plan:\n\`\`changes\n[{"type":"tighten_pauses","longerThan":0.8}]\n\`\`\nThanks.`,
    `Intro\n\`changes\n[{"type":"add_title","words":"Hi"}]\n\`\nOutro text`,
    `Proper block:\n${fence}changes\n[{"type":"voice_loud"}]\n${fence}\nEnd`,
    `The word changes is in a sentence here.`,
    `Bad JSON:\n\`changes\n[{"type":"cut_fillers",}]\n\`\n`,
    `Plan:\n\n${fence}\n[{"type":"voice_loud"}]\n${fence}\n\nMusic is next.`,
    `Numbers:\n${fence}\n[1, 2]\n${fence}`,
  ];

  for (const reply of replies) {
    it(`agrees for "${reply.slice(0, 20)}..."`, () => {
      expect(desktopProperFence(reply)).toBe(pageProperFence(reply));
    });
  }

  it("gives an unmarked block of requests its label, and leaves other blocks alone", () => {
    expect(pageProperFence(replies[6])).toContain(`${fence}changes\n[{"type":"voice_loud"}]\n${fence}\n\nMusic is next.`);
    expect(pageProperFence(replies[7])).toBe(replies[7]);
  });
});

