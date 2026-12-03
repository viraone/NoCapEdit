import { describe, it, expect } from "vitest";
import { splitReply } from "../lib/chat/splitReply";

describe("splitReply", () => {
  it("extracts a changes block", () => {
    const reply = 'Here you go.\n```changes\n[{"type":"music_volume","summary":"quieter","percent":30}]\n```\nDone.';
    const r = splitReply(reply);
    expect(r.text).toBe("Here you go.\n\nDone.");
    expect(r.raw).toEqual([{ type: "music_volume", summary: "quieter", percent: 30 }]);
    expect(r.broken).toBe(false);
  });

  it("extracts a json block holding such an array", () => {
    const reply = 'Intro\n```json\n[{"type":"set_text","summary":"s","overlayId":"o","words":"hi"}]\n```\nOutro';
    const r = splitReply(reply);
    expect(r.text).toBe("Intro\n\nOutro");
    expect(r.raw).toEqual([{ type: "set_text", summary: "s", overlayId: "o", words: "hi" }]);
    expect(r.broken).toBe(false);
  });

  it("marks a broken changes block and removes it", () => {
    const reply = 'A\n```changes\nnot json\n```\nB';
    const r = splitReply(reply);
    expect(r.text).toBe("A\n\nB");
    expect(r.raw).toEqual([]);
    expect(r.broken).toBe(true);
  });

  it("leaves an ordinary json block alone", () => {
    const reply = 'A\n```json\n{"a":1}\n```\nB';
    const r = splitReply(reply);
    expect(r.text).toBe('A\n```json\n{"a":1}\n```\nB');
    expect(r.raw).toEqual([]);
    expect(r.broken).toBe(false);
  });

  it("handles no block", () => {
    const reply = "Just text.";
    const r = splitReply(reply);
    expect(r.text).toBe("Just text.");
    expect(r.raw).toEqual([]);
    expect(r.broken).toBe(false);
  });
});
