import { describe, expect, it, beforeEach } from "vitest";
import { useEditor } from "@/store/editorStore";
import { createProject } from "@/lib/models/project";
import { usePickAsk } from "@/lib/coach/pickAsk";
import { pickOpeningNow, PICK_NOT_TAKEN, PICK_WAIT_MS } from "@/lib/chat/pickJob";

const CHANGE = { type: "pick_opening" as const, summary: "s", start: 47, end: 53, words: "She got this new kind of filter" };

beforeEach(() => {
  usePickAsk.setState({ lines: {}, ask: null });
  useEditor.setState({ project: createProject({ name: "t" }), notice: null });
});

describe("pickOpeningNow", () => {
  it("no project leaves ask null", () => {
    useEditor.setState({ project: null });
    pickOpeningNow(CHANGE, () => {});
    expect(usePickAsk.getState().ask).toBeNull();
  });

  it("with a project sets ask and ms", () => {
    let saved: (() => void) | null = null;
    let ms = 0;
    const project = useEditor.getState().project!;
    pickOpeningNow(CHANGE, (fn, m) => {
      saved = fn;
      ms = m;
    });
    const ask = usePickAsk.getState().ask;
    expect(ask?.projectId).toBe(project.id);
    expect(ask?.start).toBe(47);
    expect(ask?.end).toBe(53);
    expect(ask?.words).toBe("She got this new kind of filter");
    expect(ms).toBe(PICK_WAIT_MS);
    expect(saved).not.toBeNull();
  });

  it("not taken forgets", () => {
    let saved: (() => void) | null = null;
    pickOpeningNow(CHANGE, (fn) => {
      saved = fn;
    });
    saved!();
    expect(usePickAsk.getState().ask).toBeNull();
  });

  it("taken first does nothing", () => {
    let saved: (() => void) | null = null;
    const project = useEditor.getState().project!;
    pickOpeningNow(CHANGE, (fn) => {
      saved = fn;
    });
    usePickAsk.getState().take(project.id);
    saved!();
    expect(usePickAsk.getState().ask).toBeNull();
  });

  it("a newer ask is left alone", () => {
    let saved: (() => void) | null = null;
    pickOpeningNow(CHANGE, (fn) => {
      saved = fn;
    });
    usePickAsk.getState().request({ projectId: "other", start: 1, end: 2, words: "x" });
    saved!();
    expect(usePickAsk.getState().ask?.projectId).toBe("other");
  });

  it("PICK_NOT_TAKEN contains open the TikTok coach", () => {
    expect(PICK_NOT_TAKEN).toContain("open the TikTok coach");
  });
});
