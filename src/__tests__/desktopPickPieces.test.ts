import { describe, it, expect } from "vitest";
import { piecesMessages, parsePiecesReply, sceneFor } from "../../desktop/lib/pickPieces.mjs";

describe("piecesMessages", () => {
  it("builds system and user messages", () => {
    const ask = {
      lines: [
        { start: 0, end: 2, text: "The cat is here." },
        { start: 2, end: 4, text: "It smells bad." },
      ],
      min: 5,
      max: 10,
      about: "About the cat",
    };
    const msgs = piecesMessages(ask);
    expect(msgs.length).toBe(2);
    expect(msgs[0].role).toBe("system");
    expect(msgs[1].role).toBe("user");
    expect(msgs[1].content).toContain("About the cat");
    expect(msgs[1].content).toContain("1. [0.0-2.0] The cat is here.");
    expect(msgs[1].content).toContain("2. [2.0-4.0] [NO OPENER] It smells bad.");
  });

  it("does not contain approved text when approved is missing", () => {
    const ask = {
      lines: [{ start: 0, end: 2, text: "The cat is here." }],
      min: 5,
      max: 10,
      about: "About the cat",
    };
    const msgs = piecesMessages(ask);
    expect(msgs[0].content).not.toContain("approved are listed");
  });

  it("includes approved items when provided", () => {
    const ask = {
      lines: [{ start: 0, end: 2, text: "The cat is here." }],
      min: 5,
      max: 10,
      about: "About the cat",
      approved: [
        { label: "Opening", seconds: 4.0, words: "So the purified air is a bit different" },
        { label: "Proof", seconds: 3.5, words: "It works great" },
      ],
    };
    const msgs = piecesMessages(ask);
    expect(msgs[0].content).toContain("approved are listed");
    expect(msgs[0].content).toContain('- 4.0s Opening: "So the purified air is a bit different"');
    expect(msgs[0].content).toContain('- 3.5s Proof: "It works great"');
  });

  it("skips invalid approved items", () => {
    const ask = {
      lines: [{ start: 0, end: 2, text: "The cat is here." }],
      min: 5,
      max: 10,
      about: "About the cat",
      approved: [
        { label: "Valid", seconds: 1.0, words: "Good" },
        null,
        { label: "Bad Seconds", seconds: -1, words: "Bad" },
        { label: "No Words", seconds: 2.0, words: "" },
        { label: "Valid 2", seconds: 2.0, words: "Also Good" },
      ] as unknown as { label: string; seconds: number; words: string }[],
    };
    const msgs = piecesMessages(ask);
    expect(msgs[0].content).toContain('- 1.0s Valid: "Good"');
    expect(msgs[0].content).toContain('- 2.0s Valid 2: "Also Good"');
    expect(msgs[0].content).not.toContain("Bad Seconds");
    expect(msgs[0].content).not.toContain("No Words");
  });

  it("limits approved items to 8", () => {
    const approved = Array.from({ length: 10 }, (_, i) => ({
      label: `Item ${i}`,
      seconds: i + 1,
      words: `Words ${i}`,
    }));
    const ask = {
      lines: [{ start: 0, end: 2, text: "The cat is here." }],
      min: 5,
      max: 10,
      about: "About the cat",
      approved,
    };
    const msgs = piecesMessages(ask);
    const matches = msgs[0].content.match(/- \d+\.\ds /g);
    expect(matches).toHaveLength(8);
  });

  it("user message is the same with and without approved", () => {
    const baseAsk = {
      lines: [{ start: 0, end: 2, text: "The cat is here." }],
      min: 5,
      max: 10,
      about: "About the cat",
    };
    const askWithApproved = {
      ...baseAsk,
      approved: [{ label: "Test", seconds: 1.0, words: "Test words" }],
    };
    const msgs1 = piecesMessages(baseAsk);
    const msgs2 = piecesMessages(askWithApproved);
    expect(msgs1[1].content).toBe(msgs2[1].content);
  });

  it("sceneFor returns correct scenes", () => {
    const scenes = [
      { time: 10, shows: "A", tags: [] },
      { time: 20, shows: "B", tags: [] },
      { time: 40, shows: "C", tags: [] },
    ];
    expect(sceneFor(scenes, 18, 23)).toBe(scenes[1]);
    expect(sceneFor(scenes, 12, 14)).toBe(scenes[0]);
    expect(sceneFor(scenes, 28, 30)).toBeNull();
    expect(sceneFor([], 0, 5)).toBeNull();
  });

  it("piecesMessages with scenes adds on screen info", () => {
    const ask = {
      lines: [
        { start: 0, end: 2, text: "The cat is here." },
        { start: 2, end: 4, text: "It smells bad." },
      ],
      min: 5,
      max: 10,
      about: "About the cat",
      scenes: [
        { time: 1, shows: "Cat face", tags: ["cat"] },
        { time: 3, shows: "Litter box", tags: ["problem"] },
      ],
    };
    const msgs = piecesMessages(ask);
    expect(msgs[1].content).toContain("{on screen: Cat face; cat}");
    expect(msgs[1].content).toContain("{on screen: Litter box; problem}");
    expect(msgs[0].content).toContain("Opening");
    expect(msgs[0].content).toContain("product_in_use");
  });

  it("piecesMessages without scenes matches no scenes field", () => {
    const askBase = {
      lines: [{ start: 0, end: 2, text: "The cat is here." }],
      min: 5,
      max: 10,
      about: "About the cat",
    };
    const askEmpty = { ...askBase, scenes: [] };
    const msgsBase = piecesMessages(askBase);
    const msgsEmpty = piecesMessages(askEmpty);
    
    expect(msgsBase[0].content).not.toContain("on screen");
    expect(msgsBase[1].content).not.toContain("on screen");
    expect(msgsEmpty[0].content).not.toContain("on screen");
    expect(msgsEmpty[1].content).not.toContain("on screen");
    
    expect(msgsEmpty).toEqual(msgsBase);
  });
});

describe("parsePiecesReply", () => {
  it("drops a NOT ALLOWED line (claim)", () => {
    const ask = {
      lines: [
        { start: 0, end: 2, text: "The cat is here." },
        { start: 2, end: 4, text: "This is the best product." },
        { start: 4, end: 6, text: "It smells bad." },
      ],
      min: 2,
      max: 10,
      about: "About the cat",
    };
    const content = '{"pieces":[[1,3]],"why":"test"}';
    const result = parsePiecesReply(content, ask);
    expect(result).not.toBeNull();
    expect(result!.words).not.toContain("best");
  });

  it("removes a leaning-back opener", () => {
    const ask = {
      lines: [
        { start: 0, end: 2, text: "Next, we see the cat." },
        { start: 2, end: 4, text: "The cat is here." },
        { start: 4, end: 6, text: "It smells bad." },
      ],
      min: 2,
      max: 10,
      about: "About the cat",
    };
    const content = '{"pieces":[[1,3]],"why":"test"}';
    const result = parsePiecesReply(content, ask);
    expect(result).not.toBeNull();
    expect(result!.words).not.toContain("Next");
  });

  it("joins neighbours into one piece and non-neighbours give two", () => {
    const ask = {
      lines: [
        { start: 0, end: 2, text: "The cat is here." },
        { start: 2, end: 4, text: "It is cute." },
        { start: 4, end: 6, text: "It smells bad." },
        { start: 6, end: 8, text: "I like it." },
      ],
      min: 2,
      max: 20,
      about: "About the cat",
    };
    const content = '{"pieces":[[1,2],[4,4]],"why":"test"}';
    const result = parsePiecesReply(content, ask);
    expect(result).not.toBeNull();
    expect(result!.pieces.length).toBe(2);
  });

  it("keeps words trimmed from clauses out of the video pieces", () => {
    const w = (text: string, start: number, end: number) => ({ text, start, end });
    const ask = {
      lines: [
        {
          start: 0,
          end: 2.3,
          text: "The litter box smell goes away on this list.",
          words: [
            w("The", 0, 0.2), w("litter", 0.25, 0.5), w("box", 0.55, 0.75),
            w("smell", 0.8, 1), w("goes", 1.05, 1.25), w("away", 1.3, 1.5),
            w("on", 1.6, 1.8), w("this", 1.85, 2), w("list.", 2.05, 2.25),
          ],
        },
        {
          start: 2.3,
          end: 3,
          text: "It works great.",
          words: [w("It", 2.3, 2.5), w("works", 2.55, 2.75), w("great.", 2.8, 3)],
        },
      ],
      min: 2,
      max: 20,
      about: "About the cat",
    };
    const result = parsePiecesReply('{"pieces":[[1,2]],"why":"test"}', ask);
    expect(result).not.toBeNull();
    // "on this list" was trimmed from clause 1 but still plays, so the clauses stay two pieces.
    expect(result!.pieces.length).toBe(2);
    expect(result!.pieces[0].end).toBeLessThanOrEqual(1.6);
    expect(result!.pieces[1].start).toBeGreaterThanOrEqual(2.25);
  });

  it("too long drops the last", () => {
    const ask = {
      lines: [
        { start: 0, end: 2, text: "The cat is here." },
        { start: 2, end: 4, text: "It is cute." },
        { start: 4, end: 6, text: "It smells bad." },
      ],
      min: 2,
      max: 3,
      about: "About the cat",
    };
    const content = '{"pieces":[[1,3]],"why":"test"}';
    const result = parsePiecesReply(content, ask);
    expect(result).not.toBeNull();
    expect(result!.end).toBeLessThanOrEqual(4);
  });

  it("bad JSON gives null", () => {
    const ask = {
      lines: [{ start: 0, end: 2, text: "The cat is here." }],
      min: 2,
      max: 10,
      about: "About the cat",
    };
    expect(parsePiecesReply("not json", ask)).toBeNull();
  });

  it("rejects a piece that starts partway through a sentence when it cannot be completed", () => {
    const ask = {
      lines: [
        { start: 0, end: 10, text: "My next tip is about odor, but this is going to be about litter." },
        { start: 11, end: 16, text: "The cat likes it a lot." },
      ],
      min: 2,
      max: 30,
      about: "About the cat",
    };
    const content = '{"pieces":[[1,2]],"why":"x"}';
    const result = parsePiecesReply(content, ask);
    // Line 1 is [NOT ALLOWED] ("next tip"), so only the "but" half is left; it starts
    // partway through its sentence and cannot be completed, so no whole sentence remains.
    expect(result).toBeNull();
  });

  it("handles afterBut joining and namesSubject opening check", () => {
    const ask = {
      lines: [
        { start: 0, end: 6, text: "My next tip is about odor, but this is going to be specific to litter box odor." },
        { start: 6, end: 20, text: "I was not sure how well it would work, but I was very surprised by the results." },
      ],
      min: 5,
      max: 30,
      about: "About the cat",
    };
    const content = '{"pieces":[[3,4]],"why":"x"}';
    const result = parsePiecesReply(content, ask);
    expect(result).not.toBeNull();
    expect(result!.words.startsWith("this is going to be specific to litter box odor.")).toBe(false);
    expect(result!.words).toContain("work, but I was");
    const openingCheck = result!.checks.find((c) => c.id === "opening");
    expect(openingCheck).toBeDefined();
    expect(openingCheck!.state).toBe("fail");
  });

  it("length note uses padded pieces sum", () => {
    const ask = {
      lines: [
        { start: 0, end: 2, text: "The cat is here." },
        { start: 3, end: 5, text: "It is cute." },
        { start: 6, end: 8, text: "It smells bad." },
        { start: 9, end: 11, text: "I like it." },
      ],
      min: 2,
      max: 20,
      about: "About the cat",
    };
    const content = '{"pieces":[[1,1],[3,3]],"why":"test"}';
    const result = parsePiecesReply(content, ask);
    expect(result).not.toBeNull();
    const sum = result!.pieces.reduce((s, p) => s + (p.end - p.start), 0);
    const lengthCheck = result!.checks.find((c) => c.id === "length");
    expect(lengthCheck).toBeDefined();
    expect(lengthCheck!.note).toBe(`${Math.round(sum)} s`);
  });

  it("drops a listRef line", () => {
    const ask = {
      lines: [
        { start: 0, end: 2, text: "The cat is here." },
        { start: 2, end: 4, text: "On this list, we have a purifier." },
        { start: 4, end: 6, text: "It smells bad." },
      ],
      min: 2,
      max: 10,
      about: "About the cat",
    };
    const content = '{"pieces":[[1,3]],"why":"test"}';
    const result = parsePiecesReply(content, ask);
    expect(result).not.toBeNull();
    expect(result!.words).not.toContain("On this list");
  });

  it("removes a non-first piece starting with 'next' if previous clause not chosen", () => {
    const ask = {
      lines: [
        { start: 0, end: 2, text: "The cat is here." },
        { start: 2, end: 4, text: "It is cute." },
        { start: 4, end: 6, text: "Next, it smells bad." },
        { start: 6, end: 8, text: "I like it." },
      ],
      min: 2,
      max: 20,
      about: "About the cat",
    };
    // Choose 1 and 3. Clause 3 starts with "Next". Clause 2 is not chosen. So clause 3 should be removed.
    const content = '{"pieces":[[1,1],[3,3]],"why":"test"}';
    const result = parsePiecesReply(content, ask);
    expect(result).not.toBeNull();
    expect(result!.words).not.toContain("Next");
  });

  it("padded total stays within max when lines fill exactly max", () => {
    const ask = {
      lines: [
        { start: 0, end: 5, text: "The cat is here." },
        { start: 5, end: 10, text: "It is cute." },
      ],
      min: 2,
      max: 10,
      about: "About the cat",
    };
    const content = '{"pieces":[[1,2]],"why":"test"}';
    const result = parsePiecesReply(content, ask);
    expect(result).not.toBeNull();
    const paddedTotal = result!.pieces.reduce((s, p) => s + (p.end - p.start), 0);
    expect(paddedTotal).toBeLessThanOrEqual(ask.max);
  });

  it("drops leaning-back clauses starting with It/They/These/Those/That", () => {
    const ask = {
      lines: [
        { start: 0, end: 3, text: "My next tip is about odor, but this is going to be specific to litter box odor." },
        { start: 3, end: 12, text: "It looks like a box that sits on the litter box." },
        { start: 12, end: 20, text: "I was very surprised by the results." },
      ],
      min: 5,
      max: 30,
      about: "About the cat",
    };
    const content = '{"pieces":[[3,4]],"why":"x"}';
    const result = parsePiecesReply(content, ask);
    expect(result).not.toBeNull();
    expect(result!.words.startsWith("this is going to be specific to litter box odor.")).toBe(false);
    expect(result!.words).not.toContain("It looks");
  });

  it("keeps a good screen", () => {
    const ask = {
      lines: [
        { start: 0, end: 2, text: "The cat is here." },
        { start: 2, end: 4, text: "It smells bad." },
      ],
      min: 2,
      max: 10,
      about: "About the cat",
    };
    const content = '{"pieces":[[1,2]],"screen":"Does the cat smell?","why":"test"}';
    const result = parsePiecesReply(content, ask);
    expect(result).not.toBeNull();
    expect(result!.screenWords).toBe("Does the cat smell?");
  });

  it("falls back to default question if screen has banned word", () => {
    const ask = {
      lines: [
        { start: 0, end: 2, text: "The cat is here." },
        { start: 2, end: 4, text: "It smells bad." },
      ],
      min: 2,
      max: 10,
      about: "About the cat",
    };
    const content = '{"pieces":[[1,2]],"screen":"Eliminate the smell?","why":"test"}';
    const result = parsePiecesReply(content, ask);
    expect(result).not.toBeNull();
    expect(result!.screenWords).toBe("Does your house smell like the litter box?");
  });

  it("falls back to default question if screen is over 9 words", () => {
    const ask = {
      lines: [
        { start: 0, end: 2, text: "The cat is here." },
        { start: 2, end: 4, text: "It smells bad." },
      ],
      min: 2,
      max: 10,
      about: "About the cat",
    };
    const content = '{"pieces":[[1,2]],"screen":"Does the cat in the house smell like the litter box?","why":"test"}';
    const result = parsePiecesReply(content, ask);
    expect(result).not.toBeNull();
    expect(result!.screenWords).toBe("Does your house smell like the litter box?");
  });

  it("falls back to default question if screen is missing but text mentions smell", () => {
    const ask = {
      lines: [
        { start: 0, end: 2, text: "The cat is here." },
        { start: 2, end: 4, text: "It smells bad." },
      ],
      min: 2,
      max: 10,
      about: "About the cat",
    };
    const content = '{"pieces":[[1,2]],"why":"test"}';
    const result = parsePiecesReply(content, ask);
    expect(result).not.toBeNull();
    expect(result!.screenWords).toBe("Does your house smell like the litter box?");
  });

  it("gives empty screenWords if no screen and no litter/smell text", () => {
    const ask = {
      lines: [
        { start: 0, end: 2, text: "The cat is here." },
        { start: 2, end: 4, text: "It is cute." },
      ],
      min: 2,
      max: 10,
      about: "About the cat",
    };
    const content = '{"pieces":[[1,2]],"why":"test"}';
    const result = parsePiecesReply(content, ask);
    expect(result).not.toBeNull();
    expect(result!.screenWords).toBe("");
  });

  it("keeps a sentence with \"but\" in one piece", () => {
    const text = "I was not sure about the litter box, but the smell went away.";
    const words = text.split(" ").map((w, i) => ({ text: w, start: i * 0.4, end: i * 0.4 + 0.35 }));
    const ask = { lines: [{ start: 0, end: words[words.length - 1].end, text, words }], min: 1, max: 30, about: "cat" };
    const result = parsePiecesReply('{"pieces":[[1,2]],"why":"x"}', ask);
    expect(result!.pieces).toHaveLength(1);
  });
});
