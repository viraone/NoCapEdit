import { describe, expect, it } from "vitest";
import { historyTurns, appNote } from "@/lib/chat/chatHistory";
import { splitReply } from "@/lib/chat/splitReply";
import type { ChatMessage } from "@/lib/chat/chatStore";

function ai(partial: Partial<ChatMessage> & { text: string }): ChatMessage {
  return { id: 1, role: "ai", ...partial } as ChatMessage;
}

function you(text: string, id: number): ChatMessage {
  return { id, role: "you", text };
}

describe("historyTurns", () => {
  it("round-trips an AI message with raw through a ```changes block", () => {
    const raw = [{ type: "caption", text: "Make the captions big" }];
    const msg = ai({ text: "Here is what I suggest:", raw });
    const turns = historyTurns([msg]);
    expect(turns).toHaveLength(1);
    expect(turns[0].text).toContain("```changes");
    const parsed = splitReply(turns[0].text);
    expect(parsed.raw).toEqual(raw);
    expect(parsed.broken).toBe(false);
  });

  it("never emits the words 'Suggested changes', even when the model's own text contained such a line", () => {
    const raw = [{ type: "caption", text: "x" }];
    const msg = ai({
      text: "Sure.\n(Suggested changes: Make the captions big)\nDone.",
      raw,
    });
    const turns = historyTurns([msg]);
    expect(turns[0].text).not.toContain("Suggested changes");
    expect(turns[0].text).toContain("Done.");
    const parsed = splitReply(turns[0].text);
    expect(parsed.raw).toEqual(raw);
  });

  it("strips a '(Prepared the Schedule form:' line the model wrote", () => {
    const msg = ai({
      text: "Ok.\n(Prepared the Schedule form: {\"a\":1}. Nothing is scheduled yet.)",
    });
    const turns = historyTurns([msg]);
    expect(turns[0].text).not.toContain("Prepared the Schedule form");
    expect(turns[0].text).toBe("Ok.");
  });

  it("only keeps the last 12 messages", () => {
    const thread: ChatMessage[] = [];
    for (let i = 0; i < 20; i++) {
      thread.push(you(`m${i}`, i + 1));
    }
    const turns = historyTurns(thread);
    expect(turns).toHaveLength(12);
    expect(turns[0].text).toBe("m8");
    expect(turns[11].text).toBe("m19");
  });

  it("keeps the closed ```changes block within the 8000 limit for a 9000-char AI message", () => {
    const raw = [{ type: "caption", text: "Make the captions big" }];
    const longText = "x".repeat(9000);
    const msg = ai({ text: longText, raw });
    const turns = historyTurns([msg]);
    const text = turns[0].text;
    expect(text.length).toBeLessThanOrEqual(8000);
    expect(text.endsWith("\n```")).toBe(true);
    const parsed = splitReply(text);
    expect(parsed.raw).toEqual(raw);
    expect(parsed.broken).toBe(false);
  });

  it("appends both changes and schedule blocks when both are present", () => {
    const raw = [{ type: "caption", text: "Make the captions big" }];
    const schedule = { raw: { a: 1 } };
    const msg = ai({ text: "Here is what I suggest:", raw, schedule });
    const turns = historyTurns([msg]);
    const text = turns[0].text;
    expect(text).toContain("```changes");
    expect(text.endsWith("\n```")).toBe(true);
    expect(text).toContain("```schedule");
  });

  it("still returns a message marked hidden so the model knows what was done", () => {
    const thread: ChatMessage[] = [
      you("trim the intro", 1),
      ai({ text: "Here is what I suggest:", id: 2 }),
      { id: 3, role: "ai", text: "Done (3 steps).", by: "NoCap Edit", hidden: true },
    ];
    const turns = historyTurns(thread);
    const note = turns.find((t) => t.role === "you" && t.text.startsWith("(Note from the NoCap Edit app"));
    expect(note).toBeDefined();
    expect(note?.text).toContain("Done (3 steps).");
    expect(turns.some((t) => t.role === "ai" && t.text === "Done (3 steps).")).toBe(false);
  });

  it("appNote trims the result and ends with the guard line", () => {
    const note = appNote("  Done (2 steps).  ");
    expect(note).toContain("Done (2 steps).");
    expect(note.endsWith("only the app reports results.)")).toBe(true);
  });
});
