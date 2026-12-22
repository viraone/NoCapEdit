import { beforeEach, describe, expect, it } from "vitest";
import { useReelChat } from "@/lib/chat/chatStore";

const state = () => ({ open: useReelChat.getState().open, quiet: useReelChat.getState().quiet });

describe("how the chat panel was opened", () => {
  beforeEach(() => useReelChat.getState().setOpen(false));

  it("the robot icon opens the coach, not quiet", () => {
    useReelChat.getState().setOpen(true);
    expect(state()).toEqual({ open: true, quiet: false });
  });

  it("the chat-box icon opens it quietly", () => {
    useReelChat.getState().setOpen(true, { quiet: true });
    expect(state()).toEqual({ open: true, quiet: true });
  });

  it("closing forgets quiet, so the robot icon asks again next time", () => {
    useReelChat.getState().setOpen(true, { quiet: true });
    useReelChat.getState().setOpen(false);
    expect(state()).toEqual({ open: false, quiet: false });
    useReelChat.getState().setOpen(true);
    expect(state()).toEqual({ open: true, quiet: false });
  });

  it("showing the chat box in a coach that is already open does not make it quiet", () => {
    useReelChat.getState().setOpen(true);
    useReelChat.getState().setOpen(true, { quiet: true });
    expect(state()).toEqual({ open: true, quiet: false });
  });

  it("one click on the chat-box icon opens a closed panel, even when the box was left showing", () => {
    const chat = useReelChat.getState();
    chat.setOpen(true);
    chat.setComposerOpen(true);
    chat.setOpen(false);
    useReelChat.getState().pressChatBox();
    expect(state()).toEqual({ open: true, quiet: true });
    expect(useReelChat.getState().composerOpen).toBe(true);
  });

  it("in an open panel the chat-box icon only shows or hides the box", () => {
    useReelChat.getState().setOpen(true);
    useReelChat.getState().setComposerOpen(true);
    useReelChat.getState().pressChatBox();
    expect(useReelChat.getState().composerOpen).toBe(false);
    expect(state()).toEqual({ open: true, quiet: false });
    useReelChat.getState().pressChatBox();
    expect(useReelChat.getState().composerOpen).toBe(true);
  });
});
