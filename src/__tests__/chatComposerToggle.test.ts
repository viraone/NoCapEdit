import { describe, it, expect, beforeEach } from "vitest";
import { useReelChat } from "@/lib/chat/chatStore";

describe("useReelChat composer toggle", () => {
  beforeEach(() => {
    useReelChat.setState({ composerOpen: false, prefill: null });
  });

  it("default composerOpen is true", () => {
    expect(useReelChat.getInitialState().composerOpen).toBe(true);
  });

  it("toggleComposer flips it", () => {
    useReelChat.getState().setComposerOpen(true);
    useReelChat.getState().toggleComposer();
    expect(useReelChat.getState().composerOpen).toBe(false);
    useReelChat.getState().toggleComposer();
    expect(useReelChat.getState().composerOpen).toBe(true);
  });

  it("setComposerOpen(true) then (false)", () => {
    useReelChat.getState().setComposerOpen(true);
    expect(useReelChat.getState().composerOpen).toBe(true);
    useReelChat.getState().setComposerOpen(false);
    expect(useReelChat.getState().composerOpen).toBe(false);
  });

  it("askAbout sets composerOpen true and prefill.text", () => {
    useReelChat.getState().askAbout("hello");
    expect(useReelChat.getState().composerOpen).toBe(true);
    expect(useReelChat.getState().prefill?.text).toBe("hello");
  });

  it("calling askAbout twice increments prefill.n", () => {
    useReelChat.getState().askAbout("a");
    useReelChat.getState().askAbout("b");
    expect(useReelChat.getState().prefill?.n).toBe(2);
  });

  it("clear leaves composerOpen as it was", () => {
    useReelChat.getState().setComposerOpen(true);
    useReelChat.getState().clear("p1");
    expect(useReelChat.getState().composerOpen).toBe(true);
  });
});
