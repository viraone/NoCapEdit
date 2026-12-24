import { describe, expect, it } from "vitest";
import { fixFromQuotes } from "@/lib/chat/askQuotes";

const ASK = [
  `- Clip 1 (00:32–00:49): Start cleanly on "This is a bag of carbon."`,
  `- Clip 2 (00:57–01:15): Cut cleanly to "Instead of mounting it I propped it up."`,
  `- Top bar CTA (final 4 seconds): Bold white text: "PURRIFIEDAIR.COM" (centered).`,
  `- Fix transcript spelling everywhere: always spell "Purrified Air" (never "purified air").`,
].join("\n");

describe("fixFromQuotes", () => {
  const keep = { type: "keep_time", keep: [{ from: "00:32", to: "00:49" }, { from: "00:57", to: "01:15" }] };
  const cta = { type: "add_text", words: "PURRIFIEDAIR.COM", from: "0:46", to: "0:50", where: "top" };

  it("puts the quotes on the parts, drops finish_sentence, adds the spelling and the last seconds", () => {
    const out = fixFromQuotes([keep, cta, { type: "finish_sentence", at: "start" }], ASK) as Record<string, unknown>[];
    expect(out.map((e) => e.type)).toEqual(["keep_time", "add_text", "respell", "tidy_captions"]);
    expect((out[0].keep as { quote: string }[]).map((k) => k.quote)).toEqual([
      "This is a bag of carbon.",
      "Instead of mounting it I propped it up.",
    ]);
    expect(out[1].last).toBe(4);
    expect(out[2]).toEqual({ type: "respell", from: "purified air", to: "Purrified Air" });
  });

  it("drops word trims that would throw a kept part away, and asks for small captions when the producer did", () => {
    const trim = { type: "trim_to_words", start_on: "Instead of mounting it" };
    const out = fixFromQuotes([keep, trim], `${ASK}\n- Bottom bar captions: Small, clean white text.`) as { type: string }[];
    expect(out.map((e) => e.type)).toEqual(["keep_time", "respell", "caption_size", "tidy_captions"]);
  });

  it("writes the kept parts when the model sent none, and adds nothing to an ordinary ask", () => {
    const out = fixFromQuotes([], ASK) as { type: string; keep?: { from: string }[] }[];
    expect(out[0].keep?.map((k) => k.from)).toEqual(["0:32", "0:57"]);
    expect(fixFromQuotes([{ type: "voice_loud" }], "make it louder")).toEqual([{ type: "voice_loud" }]);
  });
});
