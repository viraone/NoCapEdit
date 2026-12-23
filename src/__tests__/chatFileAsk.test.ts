import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  canOpenFileWindow,
  openWhenAllowed,
  useFileAsk,
} from "@/lib/chat/fileAsk";

describe("canOpenFileWindow", () => {
  it("true when nav is an object with no userActivation", () => {
    expect(canOpenFileWindow({})).toBe(true);
  });
  it("true when userActivation is active", () => {
    expect(canOpenFileWindow({ userActivation: { isActive: true } })).toBe(true);
  });
  it("false when userActivation is not active", () => {
    expect(canOpenFileWindow({ userActivation: { isActive: false } })).toBe(false);
  });
  it("true when nav is null", () => {
    expect(canOpenFileWindow(null)).toBe(true);
  });
});

describe("openWhenAllowed", () => {
  beforeEach(() => {
    useFileAsk.setState({ pending: null });
  });

  it("b) nav active: open called once at once, pending null", () => {
    const open = vi.fn();
    const giveUp = vi.fn();
    openWhenAllowed({
      label: "L",
      open,
      giveUp,
      nav: { userActivation: { isActive: true } },
    });
    expect(open).toHaveBeenCalledTimes(1);
    expect(useFileAsk.getState().pending).toBeNull();
  });

  it("c) nav not active: park, choose opens once, second choose and skip do nothing", () => {
    const open = vi.fn();
    const giveUp = vi.fn();
    openWhenAllowed({
      label: "L",
      open,
      giveUp,
      nav: { userActivation: { isActive: false } },
    });
    expect(open).not.toHaveBeenCalled();
    const pending = useFileAsk.getState().pending;
    expect(pending).not.toBeNull();
    expect(pending!.label).toBe("L");
    pending!.choose();
    expect(open).toHaveBeenCalledTimes(1);
    expect(useFileAsk.getState().pending).toBeNull();
    pending!.choose();
    expect(open).toHaveBeenCalledTimes(1);
    pending!.skip();
    expect(open).toHaveBeenCalledTimes(1);
    expect(giveUp).not.toHaveBeenCalled();
  });

  it("d) nav not active, skip: giveUp once, pending null, open never", () => {
    const open = vi.fn();
    const giveUp = vi.fn();
    openWhenAllowed({
      label: "L",
      open,
      giveUp,
      nav: { userActivation: { isActive: false } },
    });
    const pending = useFileAsk.getState().pending;
    pending!.skip();
    expect(giveUp).toHaveBeenCalledTimes(1);
    expect(useFileAsk.getState().pending).toBeNull();
    expect(open).not.toHaveBeenCalled();
  });

  it("e) nav not active, abort: giveUp once, pending null", () => {
    const open = vi.fn();
    const giveUp = vi.fn();
    const controller = new AbortController();
    openWhenAllowed({
      label: "L",
      open,
      giveUp,
      signal: controller.signal,
      nav: { userActivation: { isActive: false } },
    });
    controller.abort();
    expect(giveUp).toHaveBeenCalledTimes(1);
    expect(useFileAsk.getState().pending).toBeNull();
  });

  it("f) nav active, open called, then abort: giveUp once; done then abort: still once", () => {
    const open = vi.fn();
    const giveUp = vi.fn();
    const controller = new AbortController();
    const done = openWhenAllowed({
      label: "L",
      open,
      giveUp,
      signal: controller.signal,
      nav: { userActivation: { isActive: true } },
    });
    expect(open).toHaveBeenCalledTimes(1);
    controller.abort();
    expect(giveUp).toHaveBeenCalledTimes(1);
    done();
    controller.abort();
    expect(giveUp).toHaveBeenCalledTimes(1);
  });

  it("g) nav not active, done then choose: open not called; then abort: giveUp not called", () => {
    const open = vi.fn();
    const giveUp = vi.fn();
    const controller = new AbortController();
    const done = openWhenAllowed({
      label: "L",
      open,
      giveUp,
      signal: controller.signal,
      nav: { userActivation: { isActive: false } },
    });
    const pending = useFileAsk.getState().pending;
    done();
    pending!.choose();
    expect(open).not.toHaveBeenCalled();
    controller.abort();
    expect(giveUp).not.toHaveBeenCalled();
  });

  it("h) signal already aborted: giveUp once, open never, pending null", () => {
    const open = vi.fn();
    const giveUp = vi.fn();
    const controller = new AbortController();
    controller.abort();
    openWhenAllowed({
      label: "L",
      open,
      giveUp,
      signal: controller.signal,
      nav: { userActivation: { isActive: false } },
    });
    expect(giveUp).toHaveBeenCalledTimes(1);
    expect(open).not.toHaveBeenCalled();
    expect(useFileAsk.getState().pending).toBeNull();
  });

  it("i) a second parked ask replaces the first: first giveUp once, pending holds second label", () => {
    const open1 = vi.fn();
    const giveUp1 = vi.fn();
    const open2 = vi.fn();
    const giveUp2 = vi.fn();
    openWhenAllowed({
      label: "first",
      open: open1,
      giveUp: giveUp1,
      nav: { userActivation: { isActive: false } },
    });
    openWhenAllowed({
      label: "second",
      open: open2,
      giveUp: giveUp2,
      nav: { userActivation: { isActive: false } },
    });
    expect(giveUp1).toHaveBeenCalledTimes(1);
    expect(useFileAsk.getState().pending!.label).toBe("second");
  });

  it("j) parked, choose, then stop: giveUp once, and skip does nothing", () => {
    const open = vi.fn();
    const giveUp = vi.fn();
    const controller = new AbortController();
    openWhenAllowed({
      label: "L",
      open,
      giveUp,
      signal: controller.signal,
      nav: { userActivation: { isActive: false } },
    });
    const pending = useFileAsk.getState().pending;
    pending!.choose();
    pending!.skip();
    expect(giveUp).not.toHaveBeenCalled();
    expect(open).toHaveBeenCalledTimes(1);
    controller.abort();
    expect(open).toHaveBeenCalledTimes(1);
    expect(giveUp).toHaveBeenCalledTimes(1);
  });
});
