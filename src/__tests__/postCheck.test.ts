import { describe, it, expect } from "vitest";
import { checkMessages, ownWordsProblems, applyCheck } from "../../desktop/lib/postCheck.mjs";

describe("checkMessages", () => {
  it("includes review voice and brand in system message", () => {
    const ask = {
      facts: "A cat sits.",
      voice: { speaker: "review" as const, brand: "  Acme  " }
    };
    const reply = { caption: "Hi", hashtags: [], firstComment: "", sendReason: "" };
    const msgs = checkMessages(ask, reply);
    expect(msgs[0].content).toContain("The video is another person's review");
    expect(msgs[0].content).toContain('The product is spelled exactly "Acme".');
  });

  it("formats user message with facts and seen", () => {
    const ask = { facts: "Fact1", seen: "Line1\nLine2" };
    const reply = { caption: "C", hashtags: [], firstComment: "FC", sendReason: "SR" };
    const msgs = checkMessages(ask, reply);
    expect(msgs[1].content).toContain("FACTS:\nFact1");
    expect(msgs[1].content).toContain("What the pictures show: Line1 Line2");
    expect(msgs[1].content).toContain('"caption":"C"');
  });
});

describe("ownWordsProblems", () => {
  it("flags first person in review mode", () => {
    const reply = { caption: "my cats", hashtags: [], firstComment: "", sendReason: "" };
    const probs = ownWordsProblems(reply, { speaker: "review" });
    expect(probs).toContain("The caption speaks as if the video were yours.");
  });

  it("does not flag first person in me mode", () => {
    const reply = { caption: "my cats", hashtags: [], firstComment: "", sendReason: "" };
    const probs = ownWordsProblems(reply, { speaker: "me" });
    expect(probs).not.toContain("The caption speaks as if the video were yours.");
  });

  it("flags claim words", () => {
    const reply = { caption: "eliminates", hashtags: [], firstComment: "", sendReason: "" };
    const probs = ownWordsProblems(reply, { speaker: "me" });
    expect(probs).toContain('A claim word to avoid: "eliminates".');
  });

  it("flags smell gone claims", () => {
    const reply = { caption: "It stops litter box smell.", hashtags: [], firstComment: "", sendReason: "" };
    const probs = ownWordsProblems(reply, { speaker: "me" });
    expect(probs).toContain('Says the smell is gone: "It stops litter box smell."');
  });

  it("does not flag questions about smell", () => {
    const reply = { caption: "Does it stop litter box smell?", hashtags: [], firstComment: "", sendReason: "" };
    const probs = ownWordsProblems(reply, { speaker: "me" });
    expect(probs).toEqual([]);
  });
});

describe("applyCheck", () => {
  const baseReply = { caption: "Old caption", hashtags: ["#tag"], firstComment: "Old FC", sendReason: "Old SR" };
  const baseAsk = { facts: "Facts", voice: { speaker: "me" as const } };

  it("returns null for bad JSON", () => {
    expect(applyCheck("not json", baseAsk, baseReply)).toBeNull();
  });

  it("returns null if problems is not an array", () => {
    expect(applyCheck('{"problems": "no"}', baseAsk, baseReply)).toBeNull();
  });

  it("changes only the field with a valid problem", () => {
    const text = JSON.stringify({
      problems: [{ field: "caption", quote: "Old caption", why: "bad" }],
      caption: "New caption",
      firstComment: "New FC",
      sendReason: "New SR"
    });
    const res = applyCheck(text, baseAsk, baseReply);
    expect(res).not.toBeNull();
    expect(res!.reply.caption).toBe("New caption");
    expect(res!.reply.firstComment).toBe("Old FC");
    expect(res!.reply.sendReason).toBe("Old SR");
    expect(res!.reply.hashtags).toEqual(["#tag"]);
    expect(res!.changes).toHaveLength(1);
    expect(res!.changes[0].field).toBe("caption");
  });

  it("ignores problems with made-up quotes", () => {
    const text = JSON.stringify({
      problems: [{ field: "caption", quote: "Made up", why: "bad" }],
      caption: "New caption",
      firstComment: "New FC",
      sendReason: "New SR"
    });
    const res = applyCheck(text, baseAsk, baseReply);
    expect(res).not.toBeNull();
    expect(res!.reply.caption).toBe("Old caption");
    expect(res!.changes).toHaveLength(0);
  });

  it("adds warning if rewrite is identical to old text", () => {
    const text = JSON.stringify({
      problems: [{ field: "caption", quote: "Old caption", why: "bad" }],
      caption: "Old caption",
      firstComment: "Old FC",
      sendReason: "Old SR"
    });
    const res = applyCheck(text, baseAsk, baseReply);
    expect(res).not.toBeNull();
    expect(res!.reply.caption).toBe("Old caption");
    expect(res!.warnings).toContain('bad: "Old caption"');
  });

  it("keeps old text when review voice rewrite introduces first person", () => {
    const ask = { facts: "Facts", voice: { speaker: "review" as const } };
    const reply = { caption: "The reviewer liked it.", hashtags: [], firstComment: "", sendReason: "" };
    const text = JSON.stringify({
      problems: [{ field: "caption", quote: "liked it", why: "too strong" }],
      caption: "I liked it.",
      firstComment: "",
      sendReason: ""
    });
    const res = applyCheck(text, ask, reply);
    expect(res).not.toBeNull();
    expect(res!.reply.caption).toBe("The reviewer liked it.");
    expect(res!.warnings.length).toBeGreaterThanOrEqual(1);
  });
});
