import { describe, it, expect, vi, beforeEach } from "vitest";
import type { VideoProject } from "@/lib/models/project";
import { reelFacts } from "@/lib/chat/reelFacts";
import { plainError } from "@/lib/chat/chatBridge";
import { useReelChat } from "@/lib/chat/chatStore";
import { videoPrint } from "@/lib/chat/planChanges";

vi.mock("@/lib/chat/chatBridge", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/chat/chatBridge")>()),
  askChat: vi.fn(),
}));

import { askChat } from "@/lib/chat/chatBridge";

function makeProject(): VideoProject {
  return {
    id: "p1",
    version: 1,
    name: "Test reel",
    createdAt: 0,
    updatedAt: 0,
    formatId: "9:16",
    clips: [
      {
        id: "c1",
        assetId: "a1",
        name: "photo-1",
        duration: 2,
        width: 1080,
        height: 1920,
        hasAudio: false,
        inPoint: 0,
        outPoint: 2,
        speed: 1,
        preservePitch: true,
        zoom: 1,
        pan: { x: 0, y: 0 },
        volume: 1,
        background: "#000",
        transition: { type: "none", duration: 0.5 },
      },
    ],
    cues: [
      { id: "q1", start: 0, end: 2, text: "Hey guys. I am from Montana." },
    ],
    overlays: [
      {
        id: "o1",
        kind: "text",
        variant: "title",
        text: "THANKS FOR COMING",
        start: 0,
        end: 2,
        x: 0.5,
        y: 0.22,
        fontSize: 0.05,
        fontFamily: "montserrat",
        color: "#fff",
        background: null,
        bold: true,
        italic: false,
        align: "center",
        opacity: 1,
        rotation: 0,
        maxWidth: 0.85,
      },
    ],
    voiceovers: [],
    music: null,
    subtitleStyle: {
      presetId: "clean",
      sizeScale: 1,
      y: 0.72,
      x: 0.5,
      accentColor: null,
      textColor: null,
      highlight: true,
      uppercase: null,
      maxWidth: 0.86,
      speakerColors: false,
      emoji: null,
    },
    captions: { visible: true, showTranslated: false, sourceLanguage: "en", targetLanguage: "es" },
    safeZone: "none",
  } as unknown as VideoProject;
}

describe("reelFacts", () => {
  it("produces expected blocks", () => {
    const facts = reelFacts(makeProject());
    expect(facts).toContain("Name: Test reel");
    expect(facts).toContain("Length: 2.0 seconds");
    expect(facts).toContain("Pieces in order:");
    expect(facts).toContain("1. photo-1 (0:00.0 to 0:02.0)");
    expect(facts).toContain("Words on screen:");
    expect(facts).toContain('- T1 0:00.0 to 0:02.0: "THANKS FOR COMING"');
    expect(facts).toContain("What is said (captions):");
    expect(facts).toContain("0:00.0 Hey guys. I am from Montana.");
    expect(facts).toContain("Music: none");
  });

  it("uses one line per cue with own start time", () => {
    const p = makeProject();
    p.cues = [
      { id: "q1", start: 5.06, end: 7.0, text: "about it. Now," },
      { id: "q2", start: 7.24, end: 9.0, text: "homeless people never ask" },
    ];
    const facts = reelFacts(p);
    expect(facts).toContain("0:05.1 about it. Now,");
    expect(facts).toContain("0:07.2 homeless people never ask");
  });

  it("leaves out blank cues", () => {
    const p = makeProject();
    p.cues = [
      { id: "q1", start: 1.0, end: 2.0, text: "hello" },
      { id: "q2", start: 2.0, end: 3.0, text: "   " },
      { id: "q3", start: 3.0, end: 4.0, text: "world" },
    ];
    const facts = reelFacts(p);
    const captionBlock = facts.split("What is said (captions):\n")[1].split("\n\n")[0];
    expect(captionBlock).toContain("0:01.0 hello");
    expect(captionBlock).toContain("0:03.0 world");
    expect(captionBlock).not.toContain("0:02.0");
  });

  it("falls back to packed lines for very long caption lists", () => {
    const p = makeProject();
    const cues = [];
    for (let i = 0; i < 900; i++) {
      cues.push({ id: `q${i}`, start: i * 0.5, end: i * 0.5 + 0.5, text: "word one two three four five six seven eight nine ten" });
    }
    p.cues = cues;
    const facts = reelFacts(p);
    // Should contain packed lines (12 words per line)
    // First line should have 12 words starting from first cue
    const captionBlock = facts.split("What is said (captions):\n")[1].split("\n\n")[0];
    const lines = captionBlock.split("\n");
    // Each line should have at most 12 words
    for (const line of lines) {
      const parts = line.split(" ");
      const time = parts[0];
      const words = parts.slice(1);
      expect(words.length).toBeLessThanOrEqual(12);
      expect(time).toMatch(/^\d+:\d{2}\.\d$/);
    }
    // Should not be one line per cue (900 lines)
    expect(lines.length).toBeLessThan(900);
  });

  it("includes music when present", () => {
    const p = makeProject();
    p.music = {
      assetId: "m1",
      name: "Cool track",
      duration: 60,
      volume: 0.4,
      fadeIn: 0,
      fadeOut: 0,
      startOffset: 0,
      loop: false,
    };
    const facts = reelFacts(p);
    expect(facts).toContain("Music: Cool track, volume 40%");
  });
});

describe("plainError", () => {
  it("strips the Electron wrapper", () => {
    const wrapped = "Error invoking remote method 'caption:chat': Error: boom";
    expect(plainError(wrapped)).toBe("boom");
  });

  it("returns plain strings unchanged", () => {
    expect(plainError("just a message")).toBe("just a message");
  });
});

describe("useReelChat store", () => {
  beforeEach(() => {
    // Reset store state
    useReelChat.setState({
      open: false,
      threads: {},
      busy: {},
      error: {},
    });
    vi.mocked(askChat).mockReset();
  });

  it("success stores both messages with by", async () => {
    vi.mocked(askChat).mockResolvedValue({ reply: "Hello!", by: "DeepSeek" });
    await useReelChat.getState().send("p1", "Hi", makeProject());
    const thread = useReelChat.getState().threads["p1"];
    expect(thread).toHaveLength(2);
    expect(thread[0].role).toBe("you");
    expect(thread[0].text).toBe("Hi");
    expect(thread[1].role).toBe("ai");
    expect(thread[1].text).toBe("Hello!");
    expect(thread[1].by).toBe("DeepSeek");
    expect(useReelChat.getState().busy["p1"]).toBe(false);
  });

  it("failure removes the question and sets the error", async () => {
    vi.mocked(askChat).mockRejectedValue(new Error("fail"));
    await useReelChat.getState().send("p1", "Hi", makeProject());
    const thread = useReelChat.getState().threads["p1"];
    expect(thread).toHaveLength(0);
    expect(useReelChat.getState().error["p1"]).toBe("fail");
    expect(useReelChat.getState().busy["p1"]).toBe(false);
  });

  it("empty text is ignored", async () => {
    await useReelChat.getState().send("p1", "   ", makeProject());
    expect(useReelChat.getState().threads["p1"]).toBeUndefined();
    expect(askChat).not.toHaveBeenCalled();
  });

  it("a second send while busy is ignored", async () => {
    let resolve!: (v: { reply: string; by: "Mac Studio" | "DeepSeek" }) => void;
    vi.mocked(askChat).mockReturnValue(new Promise((r) => { resolve = r; }));
    const p1 = useReelChat.getState().send("p1", "first", makeProject());
    // busy should be true now
    expect(useReelChat.getState().busy["p1"]).toBe(true);
    await useReelChat.getState().send("p1", "second", makeProject());
    // only one "you" message should exist
    const thread = useReelChat.getState().threads["p1"];
    expect(thread).toHaveLength(1);
    expect(thread[0].text).toBe("first");
    resolve({ reply: "ok", by: "Mac Studio" });
    await p1;
  });

  it("clear while busy does nothing", async () => {
    let resolve!: (v: { reply: string; by: "Mac Studio" | "DeepSeek" }) => void;
    vi.mocked(askChat).mockReturnValue(new Promise((r) => { resolve = r; }));
    const p1 = useReelChat.getState().send("p1", "hello", makeProject());
    expect(useReelChat.getState().busy["p1"]).toBe(true);
    useReelChat.getState().clear("p1");
    // thread should still have the "you" message
    const thread = useReelChat.getState().threads["p1"];
    expect(thread).toHaveLength(1);
    resolve({ reply: "ok", by: "Mac Studio" });
    await p1;
  });

  it("reply with changes block gives a proposal with one change", async () => {
    const project = makeProject();
    project.music = {
      assetId: "m1",
      name: "Cool track",
      duration: 60,
      volume: 0.4,
      fadeIn: 0,
      fadeOut: 0,
      startOffset: 0,
      loop: false,
    };
    vi.mocked(askChat).mockResolvedValue({
      reply: "Lower it.\n```changes\n[{\"type\":\"music_volume\",\"percent\":20}]\n```",
      by: "Mac Studio",
    });
    await useReelChat.getState().send("p1", "quieter", project);
    const thread = useReelChat.getState().threads["p1"];
    expect(thread).toHaveLength(2);
    const ai = thread[1];
    expect(ai.proposal).toBeDefined();
    expect(ai.proposal!.changes).toHaveLength(1);
    expect(ai.proposal!.changes[0].type).toBe("music_volume");
    expect(ai.text).toBe("Lower it.");
    expect(ai.proposal!.basis).toBe(videoPrint(project));
  });

  it("broken changes block gives the could not be read line", async () => {
    vi.mocked(askChat).mockResolvedValue({
      reply: "Try this.\n```changes\nnot json\n```",
      by: "Mac Studio",
    });
    await useReelChat.getState().send("p1", "do it", makeProject());
    const thread = useReelChat.getState().threads["p1"];
    const ai = thread[1];
    expect(ai.proposal).toBeDefined();
    expect(ai.proposal!.changes).toHaveLength(0);
    expect(ai.proposal!.refused).toContain("Its suggested change could not be read. Ask again.");
  });

  it("markApplied sets after on the proposal", async () => {
    vi.mocked(askChat).mockResolvedValue({ reply: "ok", by: "Mac Studio" });
    await useReelChat.getState().send("p1", "hi", makeProject());
    const thread = useReelChat.getState().threads["p1"];
    const aiId = thread[1].id;
    useReelChat.getState().markApplied("p1", aiId, "after-state");
    const updated = useReelChat.getState().threads["p1"][1];
    expect(updated.proposal?.after).toBe("after-state");
  });
});
