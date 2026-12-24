import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { VideoProject } from "@/lib/models/project";
import { createProject, createClip } from "@/lib/models/project";
import { useReelChat } from "@/lib/chat/chatStore";
import { useEditor } from "@/store/editorStore";
import { engine } from "@/lib/playback/engine";

vi.mock("@/lib/chat/chatBridge", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/chat/chatBridge")>()),
  askChat: vi.fn(),
}));

import { askChat } from "@/lib/chat/chatBridge";

function makeProject(id: string): VideoProject {
  const p = createProject({ name: "t" });
  p.id = id;
  const clip = {
    ...createClip({ assetId: "a", name: "A", duration: 10, width: 1920, height: 1080, hasAudio: true }),
    id: "A",
  };
  p.clips = [clip];
  return p;
}

describe("chat go-to send", () => {
  let realSeek: (t: number) => void;
  let playSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.mocked(askChat).mockReset();
    useReelChat.setState({
      open: false,
      threads: {},
      busy: {},
      error: {},
      prefill: null,
      startedAt: {},
      queued: {},
    });
    realSeek = useEditor.getState().seek;
    useEditor.setState({ seek: vi.fn() });
    playSpy = vi.spyOn(engine, "play").mockImplementation(() => {});
  });

  afterEach(() => {
    useEditor.setState({ seek: realSeek });
    playSpy.mockRestore();
  });

  it("go to 00:02 seeks and does not play", async () => {
    const pid = "go-to-1";
    const project = makeProject(pid);
    useEditor.setState({ project });

    await useReelChat.getState().send(pid, "GO TO 00:02", project);

    const seekMock = useEditor.getState().seek as ReturnType<typeof vi.fn>;
    expect(seekMock).toHaveBeenCalledTimes(1);
    expect(seekMock).toHaveBeenCalledWith(2);
    expect(playSpy).not.toHaveBeenCalled();

    const thread = useReelChat.getState().threads[pid];
    expect(thread).toHaveLength(2);
    expect(thread[0].role).toBe("you");
    expect(thread[0].text).toBe("GO TO 00:02");
    expect(thread[1].role).toBe("ai");
    expect(thread[1].text).toBe("Moved to 0:02.");
  });

  it("play from 0:01 seeks and plays", async () => {
    const pid = "go-to-2";
    const project = makeProject(pid);
    useEditor.setState({ project });

    await useReelChat.getState().send(pid, "play from 0:01", project);

    const seekMock = useEditor.getState().seek as ReturnType<typeof vi.fn>;
    expect(seekMock).toHaveBeenCalledTimes(1);
    expect(seekMock).toHaveBeenCalledWith(1);
    expect(playSpy).toHaveBeenCalledTimes(1);

    const thread = useReelChat.getState().threads[pid];
    expect(thread).toHaveLength(2);
    expect(thread[thread.length - 1].text).toBe("Playing from 0:01.");
  });

  it("store is not left busy after go to", async () => {
    const pid = "go-to-3";
    const project = makeProject(pid);
    useEditor.setState({ project });

    await useReelChat.getState().send(pid, "GO TO 00:02", project);

    expect(useReelChat.getState().busy[pid]).toBeFalsy();
  });
});
