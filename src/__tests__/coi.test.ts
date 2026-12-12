import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COI_WAIT_MS, ensureCrossOriginIsolation } from "@/lib/coi";

describe("ensureCrossOriginIsolation", () => {
  let register: ReturnType<typeof vi.fn>;
  let addEventListener: ReturnType<typeof vi.fn>;
  let reload: ReturnType<typeof vi.fn>;
  let getItem: ReturnType<typeof vi.fn>;
  let setItem: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    register = vi.fn();
    addEventListener = vi.fn();
    reload = vi.fn();
    getItem = vi.fn(() => null);
    setItem = vi.fn();

    vi.stubGlobal("window", { crossOriginIsolated: false });
    vi.stubGlobal("navigator", {
      serviceWorker: {
        register,
        controller: null,
        addEventListener,
      },
    });
    vi.stubGlobal("location", {
      search: "",
      protocol: "https:",
      hostname: "example.com",
      reload,
    });
    vi.stubGlobal("sessionStorage", { getItem, setItem });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("returns null when already isolated and does not register", () => {
    vi.stubGlobal("window", { crossOriginIsolated: true });
    const p = ensureCrossOriginIsolation();
    expect(p).toBeNull();
    expect(register).not.toHaveBeenCalled();
  });

  it("returns null when session key is set", () => {
    getItem.mockReturnValue("1");
    const p = ensureCrossOriginIsolation();
    expect(p).toBeNull();
    expect(register).not.toHaveBeenCalled();
  });

  it("returns null when ?nocoi is present", () => {
    vi.stubGlobal("location", {
      search: "?nocoi",
      protocol: "https:",
      hostname: "example.com",
      reload,
    });
    const p = ensureCrossOriginIsolation();
    expect(p).toBeNull();
    expect(register).not.toHaveBeenCalled();
  });

  it("reloads on controllerchange before wait ends; key set; done stays false after wait", async () => {
    register.mockResolvedValue({ active: false });
    const p = ensureCrossOriginIsolation();
    let done = false;
    void p!.then(() => {
      done = true;
    });

    await vi.advanceTimersByTimeAsync(0);

    const handler = addEventListener.mock.calls[0][1] as () => void;
    handler();

    expect(reload).toHaveBeenCalledTimes(1);
    expect(setItem).toHaveBeenCalledWith("reelflow-coi-reload", "1");

    await vi.advanceTimersByTimeAsync(COI_WAIT_MS + 1000);
    expect(done).toBe(false);
  });

  it("reloads when registration.active with no controller", async () => {
    register.mockResolvedValue({ active: true });
    ensureCrossOriginIsolation();

    await vi.advanceTimersByTimeAsync(0);

    expect(reload).toHaveBeenCalledTimes(1);
    expect(setItem).toHaveBeenCalledWith("reelflow-coi-reload", "1");
  });

  it("resolves without reload when register rejects", async () => {
    register.mockRejectedValue(new Error("fail"));
    const p = ensureCrossOriginIsolation();
    let done = false;
    void p!.then(() => {
      done = true;
    });

    await vi.advanceTimersByTimeAsync(0);

    expect(done).toBe(true);
    expect(reload).not.toHaveBeenCalled();
  });

  it("resolves after wait when nothing happens; later controllerchange does not reload", async () => {
    register.mockResolvedValue({ active: false });
    const p = ensureCrossOriginIsolation();
    let done = false;
    void p!.then(() => {
      done = true;
    });

    await vi.advanceTimersByTimeAsync(0);

    await vi.advanceTimersByTimeAsync(COI_WAIT_MS - 1);
    expect(done).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    expect(done).toBe(true);

    const handler = addEventListener.mock.calls[0][1] as () => void;
    handler();
    expect(reload).not.toHaveBeenCalled();
  });

  it("resolves after wait when register never settles", async () => {
    register.mockReturnValue(new Promise(() => {}));
    const p = ensureCrossOriginIsolation();
    let done = false;
    void p!.then(() => {
      done = true;
    });

    await vi.advanceTimersByTimeAsync(0);
    expect(done).toBe(false);

    await vi.advanceTimersByTimeAsync(COI_WAIT_MS);
    expect(done).toBe(true);
  });
});
