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
    expect(out.map((e) => e.type)).toEqual(["keep_time", "respell", "caption_size", "tidy_captions", "add_text"]);
  });

  it("writes the kept parts when the model sent none, and adds nothing to an ordinary ask", () => {
    const out = fixFromQuotes([], ASK) as { type: string; keep?: { from: string }[] }[];
    expect(out[0].keep?.map((k) => k.from)).toEqual(["0:32", "0:57"]);
    expect(fixFromQuotes([{ type: "voice_loud" }], "make it louder")).toEqual([{ type: "voice_loud" }]);
  });

  it("adds the end card the model left out, but never for a line about cutting", () => {
    const out = fixFromQuotes([keep], ASK) as Record<string, unknown>[];
    expect(out.find((e) => e.type === "add_text")).toMatchObject({ words: "PURRIFIEDAIR.COM", last: 4, where: "top" });

    const cut = fixFromQuotes([keep], 'Cut the last 3 seconds where the text "bye" is said.') as { type: string }[];
    expect(cut.some((e) => e.type === "add_text")).toBe(false);
  });

  it("adds the fade the producer asked for when only the music came", () => {
    const fade = (ask: string) => (fixFromQuotes([{ type: "add_music", volume: 9 }], ask) as Record<string, unknown>[]).find((e) => e.type === "music_fade");
    expect(fade("Add lo-fi music at 9%, with a clean 1-second fade-out at the end.")).toMatchObject({ out: 1 });
    expect(fade("Add music, fading out smoothly over the final 2 seconds.")).toMatchObject({ out: 2 });
    expect(fade("Add some music.")).toBeUndefined();
  });

  it("reads 'final N seconds' after the quoted words on the same line", () => {
    const ask = 'Add a banner "More cats, more litter box smell?" at the top for the first 5 seconds.\nAdd a banner "Which box do your cats use?" at the top for the final 4 seconds.';
    const entries = [
      { type: "add_text", words: "More cats, more litter box smell?", from: "0:00", to: "0:05", where: "top" },
      { type: "add_text", words: "Which box do your cats use?", from: "0:15", to: "0:19", where: "top" },
    ];
    const out = fixFromQuotes(entries, ask) as Record<string, unknown>[];
    expect(out.filter((e) => e.type === "add_text")).toHaveLength(2);
    expect(out.find((e) => e.words === "Which box do your cats use?")?.last).toBe(4);
    expect(out.find((e) => e.words === "More cats, more litter box smell?")?.last).toBeUndefined();
  });

  it("reads 'last N seconds' after the quoted words", () => {
    const ask = 'Put "Shop now" on screen for the last 3 seconds';
    const entries = [{ type: "add_text", words: "Shop now", from: "0:00", to: "0:03", where: "top" }];
    const out = fixFromQuotes(entries, ask) as Record<string, unknown>[];
    expect(out.find((e) => e.words === "Shop now")?.last).toBe(3);
  });

  it("does not read 'final N seconds' after the quoted words when a full stop is in between", () => {
    const ask = 'Add "Hello" at the top. Then trim the final 4 seconds.';
    const entries = [{ type: "add_text", words: "Hello", from: "0:00", to: "0:05", where: "top" }];
    const out = fixFromQuotes(entries, ask) as Record<string, unknown>[];
    expect(out.find((e) => e.words === "Hello")?.last).toBeUndefined();
  });
});

describe("spelling asked once", () => {
  const spellings = (list: Record<string, unknown>[]) => list.filter((e) => e.type === "respell" || e.type === "fix_spelling");
  const ASK = 'Fix transcript spelling everywhere: always spell "Purrified Air" (never "purified air").';

  it("does not add a respell when the AI already sent a fix_spelling for the same wrong spelling", () => {
    const out = fixFromQuotes([{ type: "fix_spelling", from: "purified air", to: "Purrified Air" }], ASK) as Record<string, unknown>[];
    expect(spellings(out)).toHaveLength(1);
    expect(out.some((e) => e.type === "respell")).toBe(false);
  });

  it("keeps the AI's fix_spelling (with remember) when capitals differ", () => {
    const out = fixFromQuotes([{ type: "fix_spelling", from: "Purified Air", to: "Purrified Air", remember: true }], ASK) as Record<string, unknown>[];
    expect(spellings(out)).toHaveLength(1);
    expect(spellings(out)[0].remember).toBe(true);
  });

  it("adds a respell when the AI sent no spelling request", () => {
    const out = fixFromQuotes([], ASK) as Record<string, unknown>[];
    expect(spellings(out)).toHaveLength(1);
    expect(out.find((e) => e.type === "respell")).toEqual({ type: "respell", from: "purified air", to: "Purrified Air" });
  });
});

