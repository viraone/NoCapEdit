import { describe, expect, it } from "vitest";
import { afterShare } from "../../desktop/lib/afterShare.mjs";

type Args = Parameters<typeof afterShare>[0];

function look(overrides: Partial<Args>): Args {
  return {
    nodes: [{ id: "feed_tab" }],
    shareId: "your_story_share_shortcut_button",
    pidBefore: "123",
    pidNow: "123",
    focus: "mCurrentFocus=Window{1a u0 com.instagram.android/com.instagram.mainactivity.InstagramMainActivity}",
    ...overrides,
  };
}

describe("afterShare", () => {
  it("returns left when nothing changed", () => {
    expect(afterShare(look({}))).toBe("left");
  });

  it("returns closed when pidNow is empty", () => {
    expect(afterShare(look({ pidNow: "" }))).toBe("closed");
  });

  it("returns closed when pidNow differs (restarted)", () => {
    expect(afterShare(look({ pidNow: "456" }))).toBe("closed");
  });

  it("returns left when pidBefore has multiple pids", () => {
    expect(afterShare(look({ pidBefore: "123 200" }))).toBe("left");
  });

  it("returns left when pidBefore is empty and pidNow differs", () => {
    expect(afterShare(look({ pidBefore: "", pidNow: "456" }))).toBe("left");
  });

  it("returns wait when pidNow is null", () => {
    expect(afterShare(look({ pidNow: null }))).toBe("wait");
  });

  it("returns wait when focus is empty", () => {
    expect(afterShare(look({ focus: "" }))).toBe("wait");
  });

  it("returns wait when focus is launcher", () => {
    expect(afterShare(look({ focus: "mCurrentFocus=Window{2b u0 com.google.android.apps.nexuslauncher/.NexusLauncherActivity}" }))).toBe("wait");
  });

  it("returns closed when focus is application error", () => {
    expect(afterShare(look({ focus: "mCurrentFocus=Window{3c u0 Application Error: com.instagram.android}" }))).toBe("closed");
  });

  it("returns wait when nodes contain aerr_close", () => {
    expect(afterShare(look({ nodes: [{ id: "aerr_close" }] }))).toBe("wait");
  });

  it("returns wait when nodes are empty", () => {
    expect(afterShare(look({ nodes: [] }))).toBe("wait");
  });

  it("returns wait when nodes contain the share button", () => {
    expect(afterShare(look({ nodes: [{ id: "your_story_share_shortcut_button" }] }))).toBe("wait");
  });
});
