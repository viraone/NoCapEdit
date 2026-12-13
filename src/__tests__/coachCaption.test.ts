import { beforeEach, describe, expect, it } from "vitest";
import { useReelChat } from "@/lib/chat/chatStore";
import { useCoachCaption, editCaptionInCoach } from "@/lib/coach/coachCaption";

describe("coachCaption", () => {
  beforeEach(() => {
    useReelChat.setState({ open: false });
    useCoachCaption.setState({ cueId: null });
  });

  it("returns false and does not change cueId when coach is closed", () => {
    const result = editCaptionInCoach("a");
    expect(result).toBe(false);
    expect(useCoachCaption.getState().cueId).toBeNull();
  });

  it("returns true and sets cueId when coach is open", () => {
    useReelChat.setState({ open: true });
    const result = editCaptionInCoach("a");
    expect(result).toBe(true);
    expect(useCoachCaption.getState().cueId).toBe("a");
  });

  it("changes cueId on second call", () => {
    useReelChat.setState({ open: true });
    editCaptionInCoach("a");
    editCaptionInCoach("b");
    expect(useCoachCaption.getState().cueId).toBe("b");
  });

  it("close() sets cueId back to null", () => {
    useReelChat.setState({ open: true });
    editCaptionInCoach("a");
    useCoachCaption.getState().close();
    expect(useCoachCaption.getState().cueId).toBeNull();
  });
});
