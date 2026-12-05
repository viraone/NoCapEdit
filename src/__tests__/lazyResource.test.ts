import { describe, expect, it, vi } from "vitest";
import { lazyResource, LoadFailedError } from "@/lib/tracking/lazyResource";

describe("lazyResource", () => {
  it("loads once and returns the same value for two get() calls", async () => {
    const load = vi.fn().mockResolvedValue("value");
    const dispose = vi.fn();
    const resource = lazyResource(load, { limitMs: 20, tries: 1, dispose });

    const [v1, v2] = await Promise.all([resource.get(), resource.get()]);

    expect(v1).toBe("value");
    expect(v2).toBe("value");
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("rejects with LoadFailedError after retries and does not call load again on subsequent get", async () => {
    const load = vi.fn().mockReturnValue(new Promise(() => {})); // never settles
    const dispose = vi.fn();
    const resource = lazyResource(load, { limitMs: 20, tries: 2, dispose });

    await expect(resource.get()).rejects.toThrow(LoadFailedError);
    expect(load).toHaveBeenCalledTimes(2);

    await expect(resource.get()).rejects.toThrow(LoadFailedError);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("resolves on second try if first rejects", async () => {
    const load = vi
      .fn()
      .mockRejectedValueOnce(new Error("fail"))
      .mockResolvedValueOnce("success");
    const dispose = vi.fn();
    const resource = lazyResource(load, { limitMs: 20, tries: 2, dispose });

    const value = await resource.get();

    expect(value).toBe("success");
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("disposes value if load resolves after limit", async () => {
    let resolveLoad: (value: string) => void = () => {};
    const load = vi.fn().mockReturnValue(
      new Promise<string>((resolve) => {
        resolveLoad = resolve;
      })
    );
    const dispose = vi.fn();
    const resource = lazyResource(load, { limitMs: 20, tries: 1, dispose });

    const getPromise = resource.get();
    await expect(getPromise).rejects.toThrow(LoadFailedError);

    // Resolve the load promise after the timeout has occurred
    resolveLoad("late-value");

    // Allow microtasks to flush
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(dispose).toHaveBeenCalledWith("late-value");
  });

  it("rejects with AbortError on abort during load, and allows retry on next get", async () => {
    const load = vi.fn().mockReturnValue(new Promise(() => {})); // never settles
    const dispose = vi.fn();
    const resource = lazyResource(load, { limitMs: 20, tries: 1, dispose });

    const controller = new AbortController();
    const getPromise = resource.get(controller.signal);

    controller.abort();

    await expect(getPromise).rejects.toThrow(expect.objectContaining({ name: "AbortError" }));
    expect(load).toHaveBeenCalledTimes(1);

    // Next get should call load again
    load.mockResolvedValueOnce("retry-value");
    const value = await resource.get();
    expect(value).toBe("retry-value");
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("rejects with AbortError if signal is already aborted and does not call load", async () => {
    const load = vi.fn().mockResolvedValue("value");
    const dispose = vi.fn();
    const resource = lazyResource(load, { limitMs: 20, tries: 1, dispose });

    const controller = new AbortController();
    controller.abort();

    await expect(resource.get(controller.signal)).rejects.toThrow(expect.objectContaining({ name: "AbortError" }));
    expect(load).not.toHaveBeenCalled();
  });

  it("close() disposes loaded value exactly once and subsequent get rejects", async () => {
    const load = vi.fn().mockResolvedValue("value");
    const dispose = vi.fn();
    const resource = lazyResource(load, { limitMs: 20, tries: 1, dispose });

    await resource.get();
    expect(load).toHaveBeenCalledTimes(1);

    resource.close();
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(dispose).toHaveBeenCalledWith("value");

    await expect(resource.get()).rejects.toThrow(LoadFailedError);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("close() while load is running disposes value when it resolves", async () => {
    let resolveLoad: (value: string) => void = () => {};
    const load = vi.fn().mockReturnValue(
      new Promise<string>((resolve) => {
        resolveLoad = resolve;
      })
    );
    const dispose = vi.fn();
    const resource = lazyResource(load, { limitMs: 20, tries: 1, dispose });

    const getPromise = resource.get();
    resource.close();

    resolveLoad("value");

    await expect(getPromise).rejects.toThrow(expect.objectContaining({ name: "AbortError" }));
    expect(dispose).toHaveBeenCalledWith("value");
  });
});
