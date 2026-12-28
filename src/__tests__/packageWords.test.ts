import { beforeEach, describe, expect, it } from "vitest";
import { hasPostWords, usePackage } from "@/lib/coach/packageStore";
import { tiktokText } from "@/lib/coach/sendCaption";
import { EMPTY_VOICE } from "@/lib/coach/postVoice";
import { useEditor } from "@/store/editorStore";
import type { VideoProject } from "@/lib/models/project";

const makeProject = (id: string): VideoProject =>
  ({ id, clips: [], cues: [], overlays: [], voiceovers: [], music: null, name: id }) as unknown as VideoProject;

describe("packageWords", () => {
  beforeEach(() => {
    useEditor.setState({ project: null });
    usePackage.setState({
      projectId: null, print: "", status: "idle", written: false, caption: "", hashtags: "",
      comment: "", sendReason: "", by: null, note: null, rows: [], voice: EMPTY_VOICE, writtenVoice: "", check: null,
    });
  });

  it("counts hand-typed caption or hashtags for the open project without AI Write", () => {
    usePackage.getState().open("p1");
    usePackage.getState().set("caption", "Typed caption");
    expect(hasPostWords(usePackage.getState(), "p1")).toBe(true);
    expect(tiktokText({ caption: usePackage.getState().caption, hashtags: "", voice: EMPTY_VOICE })).toBe("Typed caption");

    usePackage.getState().set("caption", "");
    usePackage.getState().set("hashtags", "#cattok");
    expect(hasPostWords(usePackage.getState(), "p1")).toBe(true);
    expect(tiktokText({ caption: "", hashtags: usePackage.getState().hashtags, voice: EMPTY_VOICE })).toBe("#cattok");
  });

  it("returns false when boxes are empty or whitespace-only, even if written is true", () => {
    usePackage.setState({ projectId: "p1", written: true, caption: "   ", hashtags: "\n " });
    expect(hasPostWords(usePackage.getState(), "p1")).toBe(false);
  });

  it("never counts words left over from another project", () => {
    usePackage.setState({ projectId: "p1", written: true, caption: "Old caption", hashtags: "#old" });
    expect(hasPostWords(usePackage.getState(), "p2")).toBe(false);
    expect(hasPostWords(usePackage.getState(), null)).toBe(false);
  });

  it("clears leftover fields from another project when typing over them in the newly open project", () => {
    usePackage.setState({
      projectId: "p1", written: true, caption: "Old A", hashtags: "#oldA", comment: "c1", sendReason: "r1", by: "Studio",
    });
    useEditor.setState({ project: makeProject("p2") });
    usePackage.getState().set("caption", "New B");
    const s = usePackage.getState();
    expect(s.projectId).toBe("p2");
    expect(s.caption).toBe("New B");
    expect(s.hashtags).toBe("");
    expect(s.comment).toBe("");
    expect(s.written).toBe(false);
    expect(hasPostWords(s, "p2")).toBe(true);
  });
});
