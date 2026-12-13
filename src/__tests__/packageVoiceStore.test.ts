import { describe, expect, it } from "vitest";
import { usePackage, seenFor } from "@/lib/coach/packageStore";
import { useCoach } from "@/lib/coach/coachStore";
import { coachPrint } from "@/lib/coach/banner";
import type { VideoProject } from "@/lib/models/project";

const project = {
  id: "p1",
  clips: [],
  cues: [],
  overlays: [],
  voiceovers: [],
  music: null,
  name: "t",
} as unknown as VideoProject;

describe("packageVoiceStore", () => {
  it("setVoice changes state", () => {
    usePackage.getState().setVoice({ speaker: "me", name: "n", got: "nothing", brand: "b" });
    expect(usePackage.getState().voice.speaker).toBe("me");
  });

  it("seenFor is empty for wrong watchedPrint", () => {
    useCoach.setState({ projectId: "p1", watched: { about: "A cat", kind: "cat" as const }, watchedPrint: "wrong" });
    expect(seenFor(project)).toBe("");
  });

  it("seenFor is empty for another project id", () => {
    useCoach.setState({ projectId: "other", watched: { about: "A cat", kind: "cat" as const }, watchedPrint: coachPrint(project) });
    expect(seenFor(project)).toBe("");
  });

  it("seenFor returns about when both match", () => {
    useCoach.setState({ projectId: "p1", watched: { about: "A cat", kind: "cat" as const }, watchedPrint: coachPrint(project) });
    expect(seenFor(project)).toBe("A cat");
  });
});
