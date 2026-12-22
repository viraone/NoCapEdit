import { beforeEach, describe, expect, it } from "vitest";
import { useReelChat } from "@/lib/chat/chatStore";

describe("chat panel expansion", () => {
  beforeEach(() => {
    useReelChat.setState({ open: false, quiet: false, composerOpen: false, expanded: false });
  });

  it("toggleExpanded flips the expanded state", () => {
    expect(useReelChat.getState().expanded).toBe(false);
    useReelChat.getState().toggleExpanded();
    expect(useReelChat.getState().expanded).toBe(true);
    useReelChat.getState().toggleExpanded();
    expect(useReelChat.getState().expanded).toBe(false);
  });

  it("closing and reopening the panel keeps the expanded state", () => {
    useReelChat.getState().toggleExpanded();
    expect(useReelChat.getState().expanded).toBe(true);
    useReelChat.getState().setOpen(false);
    useReelChat.getState().setOpen(true);
    expect(useReelChat.getState().expanded).toBe(true);
  });

  it("pressChatBox does not change the expanded state", () => {
    useReelChat.getState().toggleExpanded();
    expect(useReelChat.getState().expanded).toBe(true);
    useReelChat.getState().pressChatBox();
    expect(useReelChat.getState().expanded).toBe(true);
  });
});
