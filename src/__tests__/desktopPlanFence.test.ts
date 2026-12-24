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
  ];

  for (const reply of replies) {
    it(`agrees for "${reply.slice(0, 20)}..."`, () => {
      expect(desktopProperFence(reply)).toBe(pageProperFence(reply));
    });
  }
});
