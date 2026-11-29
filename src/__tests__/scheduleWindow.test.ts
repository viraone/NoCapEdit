import { describe, expect, it } from "vitest";
import { useScheduleWindow } from "@/lib/schedule/scheduleStore";

describe("useScheduleWindow", () => {
  it("show opens when not held", () => {
    useScheduleWindow.setState({ open: false, held: false, refused: false });
    useScheduleWindow.getState().show();
    expect(useScheduleWindow.getState().open).toBe(true);
    expect(useScheduleWindow.getState().refused).toBe(false);
  });

  it("show while held leaves open false and sets refused", () => {
    useScheduleWindow.setState({ open: false, held: true, refused: false });
    useScheduleWindow.getState().show();
    expect(useScheduleWindow.getState().open).toBe(false);
    expect(useScheduleWindow.getState().refused).toBe(true);
  });

  it("setHeld(false) clears refused and show works again", () => {
    useScheduleWindow.setState({ open: false, held: true, refused: true });
    useScheduleWindow.getState().setHeld(false);
    expect(useScheduleWindow.getState().refused).toBe(false);
    expect(useScheduleWindow.getState().held).toBe(false);
    useScheduleWindow.getState().show();
    expect(useScheduleWindow.getState().open).toBe(true);
  });
});
