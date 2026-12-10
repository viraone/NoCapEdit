import { describe, it, expect, vi, beforeEach } from "vitest";
import type { VideoProject } from "@/lib/models/project";
import { useReelChat } from "@/lib/chat/chatStore";
import { useEditor } from "@/store/editorStore";

vi.mock("@/lib/chat/chatBridge", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/chat/chatBridge")>()),
  askChat: vi.fn(),
}));

import { askChat } from "@/lib/chat/chatBridge";

function makeProject(id: string): VideoProject {
  return {
    id,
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
    overlays: [],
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

interface Call {
  resolve: (v: { reply: string; by: "Mac Studio" | "DeepSeek" }) => void;
  reject: (e: unknown) => void;
}

describe("chat stop and waiting-message behaviour", () => {
  let calls: Call[];

  beforeEach(() => {
    calls = [];
    vi.mocked(askChat).mockReset();
    vi.mocked(askChat).mockImplementation(
      () =>
        new Promise((resolve, reject) => {
          calls.push({ resolve, reject });
        }),
    );
    useReelChat.setState({
      open: false,
      threads: {},
      busy: {},
      error: {},
      prefill: null,
      startedAt: {},
      queued: {},
    });
  });

  it("stop ignores a late answer and adds 'Stopped.'", async () => {
    const pid = "stop-late";
    const project = makeProject(pid);
    useEditor.setState({ project });

    const sendPromise = useReelChat.getState().send(pid, "hello", project);
    await vi.waitFor(() => expect(calls.length).toBe(1));

    const waiting = useReelChat.getState().stop(pid);
    expect(waiting).toBe("");

    // Resolve the late answer — it should be ignored
    calls[0].resolve({ reply: "late reply", by: "Mac Studio" });
    await sendPromise;

    const thread = useReelChat.getState().threads[pid];
    expect(thread).toHaveLength(2);
    expect(thread[0].role).toBe("you");
    expect(thread[0].text).toBe("hello");
    expect(thread[1].role).toBe("ai");
    expect(thread[1].text).toBe("Stopped.");
    expect(useReelChat.getState().busy[pid]).toBe(false);
  });

  it("stop returns the waiting text", async () => {
    const pid = "stop-waiting";
    const project = makeProject(pid);
    useEditor.setState({ project });

    const sendPromise = useReelChat.getState().send(pid, "first", project);
    await vi.waitFor(() => expect(calls.length).toBe(1));

    useReelChat.getState().queue(pid, "waiting message");
    const waiting = useReelChat.getState().stop(pid);
    expect(waiting).toBe("waiting message");

    calls[0].resolve({ reply: "ok", by: "Mac Studio" });
    await sendPromise;

    // queued should be cleared
    expect(useReelChat.getState().queued[pid]).toBe("");
  });

  it("a waiting message is sent after the first answer arrives", async () => {
    const pid = "queue-send";
    const project = makeProject(pid);
    useEditor.setState({ project });

    const sendPromise = useReelChat.getState().send(pid, "first", project);
    await vi.waitFor(() => expect(calls.length).toBe(1));

    useReelChat.getState().queue(pid, "queued text");

    calls[0].resolve({ reply: "first reply", by: "Mac Studio" });
    await sendPromise;

    await vi.waitFor(() => expect(calls.length).toBe(2));

    const thread = useReelChat.getState().threads[pid];
    // you(first), ai(first reply), you(queued text)
    expect(thread).toHaveLength(3);
    expect(thread[0].text).toBe("first");
    expect(thread[1].text).toBe("first reply");
    expect(thread[2].role).toBe("you");
    expect(thread[2].text).toBe("queued text");

    // Resolve the second call so the promise settles
    calls[1].resolve({ reply: "second reply", by: "Mac Studio" });
  });

  it("a failed answer does not send the waiting message but puts it in prefill", async () => {
    const pid = "queue-fail";
    const project = makeProject(pid);
    useEditor.setState({ project });

    const sendPromise = useReelChat.getState().send(pid, "first", project);
    await vi.waitFor(() => expect(calls.length).toBe(1));

    useReelChat.getState().queue(pid, "queued text");

    calls[0].reject(new Error("boom"));
    await sendPromise;

    // The queued text should NOT have been sent as a new request
    expect(calls.length).toBe(1);

    // It should be in prefill
    const prefill = useReelChat.getState().prefill;
    expect(prefill).not.toBeNull();
    expect(prefill!.text).toBe("queued text");

    // The "you" message for the failed send should be removed
    const thread = useReelChat.getState().threads[pid];
    expect(thread).toHaveLength(0);
    expect(useReelChat.getState().error[pid]).toBe("boom");
  });

  it("send while busy does nothing", async () => {
    const pid = "busy-send";
    const project = makeProject(pid);
    useEditor.setState({ project });

    const sendPromise = useReelChat.getState().send(pid, "first", project);
    await vi.waitFor(() => expect(calls.length).toBe(1));

    // Try to send while busy — should be ignored
    await useReelChat.getState().send(pid, "second", project);

    const thread = useReelChat.getState().threads[pid];
    expect(thread).toHaveLength(1);
    expect(thread[0].text).toBe("first");

    calls[0].resolve({ reply: "ok", by: "Mac Studio" });
    await sendPromise;
  });

  it("a new send after stop is not disturbed by the old answer", async () => {
    const pid = "stop-new";
    const project = makeProject(pid);
    useEditor.setState({ project });

    const firstSend = useReelChat.getState().send(pid, "first", project);
    await vi.waitFor(() => expect(calls.length).toBe(1));

    useReelChat.getState().stop(pid);

    // Now send a new message
    const secondSend = useReelChat.getState().send(pid, "second", project);
    await vi.waitFor(() => expect(calls.length).toBe(2));

    // Resolve the old (first) call — should be ignored
    calls[0].resolve({ reply: "old reply", by: "Mac Studio" });
    await firstSend;

    // Resolve the new (second) call
    calls[1].resolve({ reply: "new reply", by: "DeepSeek" });
    await secondSend;

    const thread = useReelChat.getState().threads[pid];
    // you(first), ai(Stopped.), you(second), ai(new reply)
    expect(thread).toHaveLength(4);
    expect(thread[0].text).toBe("first");
    expect(thread[1].text).toBe("Stopped.");
    expect(thread[2].text).toBe("second");
    expect(thread[3].text).toBe("new reply");
    expect(thread[3].by).toBe("DeepSeek");
  });
});
