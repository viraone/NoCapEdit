import { describe, expect, it } from "vitest";
import { quotedPartsFromAsk, snapToQuote } from "@/lib/chat/quotedParts";

const make = (s: string) => s.split(" ").map((text, i) => ({ text, start: i, end: i + 0.8 }));
const HEARD = make(
  "odor filtration media. So this is a 2 .2 pound bag of carbon from your cat's litter box. It has antimicrobial benefits.",
);
const at = (t: string) => HEARD[HEARD.findIndex((w) => w.text === t)];
const QUOTE = "This is a 2.2 pound bag of carbon from your cat's litter box.";

describe("quotedPartsFromAsk", () => {
  it("reads listed parts with their quotes and ignores cut lines", () => {
    const ask = [
      `- Clip 1 — Inside (00:32–00:49): Start cleanly on "This is a bag."`,
      "- Clip 3 — Quote (01:25–01:38): Start cleanly on “The smell went.” (Trim the word \"But\".)",
      `- Cut 00:00–00:31 completely (skip "My next recommendation...").`,
      `- Top bar hook (00:00–00:05): Bold white text: "Honest review" (top bar).`,
    ].join("\n");
    expect(quotedPartsFromAsk(ask)).toEqual([
      { from: 32, to: 49, quote: "This is a bag." },
      { from: 85, to: 98, quote: "The smell went." },
    ]);
  });
});

describe("snapToQuote", () => {
  it("cuts on the quoted words, not the listed times", () => {
    const r = snapToQuote({ from: 1, to: 14, quote: QUOTE }, HEARD);
    expect(r.from).toBeCloseTo(at("this").start - 0.05);
    expect(r.to).toBeCloseTo(at("box.").end + 0.08);
  });
  it("leaves out a leading But and reads purified as Purrified", () => {
    const ws = make("but the purified air removed the odor in the whole litter box. We were excited.");
    const r = snapToQuote({ from: 0, to: 9, quote: "The Purrified Air removed the odor in the whole litter box." }, ws);
    expect(r.from).toBeCloseTo(ws[1].start - 0.05);
  });
  it("keeps the listed times when the words are never said", () => {
    const r = snapToQuote({ from: 5, to: 15, quote: QUOTE }, make("nothing here matches at all"));
    expect(r).toEqual({ from: 5, to: 15, startFound: false, endFound: false });
  });
  it("takes only the start from a few opening words", () => {
    const r = snapToQuote({ from: 1, to: 20, quote: "This is a 2.2 pound bag" }, HEARD);
    expect(r).toMatchObject({ startFound: true, endFound: false, to: 20 });
  });
});
