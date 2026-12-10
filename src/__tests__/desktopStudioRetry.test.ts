import { describe, it, expect, vi } from "vitest";
import { askStudioTwice } from "../../desktop/lib/studioRetry.mjs";

describe("askStudioTwice", () => {
  it("returns reply on first success", async () => {
    const ask = vi.fn().mockResolvedValue("content");
    const parse = vi.fn().mockReturnValue("reply");
    const onError = vi.fn();

    const result = await askStudioTwice(ask, parse, onError);

    expect(result).toEqual({ reply: "reply" });
    expect(ask).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
  });

  it("retries when first answer cannot be read", async () => {
    const ask = vi.fn()
      .mockResolvedValueOnce("bad content")
      .mockResolvedValueOnce("good content");
    const parse = vi.fn()
      .mockReturnValueOnce(null)
      .mockReturnValueOnce("reply");
    const onError = vi.fn();

    const result = await askStudioTwice(ask, parse, onError);

    expect(result).toEqual({ reply: "reply" });
    expect(ask).toHaveBeenCalledTimes(2);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith("The Mac Studio's answer could not be read.", "");
  });

  it("gives up after two unreadable answers", async () => {
    const ask = vi.fn().mockResolvedValue("bad content");
    const parse = vi.fn().mockReturnValue(null);
    const onError = vi.fn();

    const result = await askStudioTwice(ask, parse, onError);

    expect(result).toEqual({ reply: null, why: "The Mac Studio's answer could not be read." });
    expect(ask).toHaveBeenCalledTimes(2);
    expect(onError).toHaveBeenCalledTimes(2);
  });

  it("retries on network error", async () => {
    const ask = vi.fn()
      .mockRejectedValueOnce(new Error("Network error"))
      .mockResolvedValueOnce("content");
    const parse = vi.fn().mockReturnValue("reply");
    const onError = vi.fn();

    const result = await askStudioTwice(ask, parse, onError);

    expect(result).toEqual({ reply: "reply" });
    expect(ask).toHaveBeenCalledTimes(2);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith("The Mac Studio did not answer.", "Network error");
  });

  it("does not retry on timeout", async () => {
    const timeoutError = new Error("Timeout");
    timeoutError.name = "TimeoutError";
    const ask = vi.fn().mockRejectedValue(timeoutError);
    const parse = vi.fn();
    const onError = vi.fn();

    const result = await askStudioTwice(ask, parse, onError);

    expect(result).toEqual({ reply: null, why: "The Mac Studio did not answer." });
    expect(ask).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it("does not retry when not set up", async () => {
    const ask = vi.fn().mockRejectedValue(new Error("Studio is not set up"));
    const parse = vi.fn();
    const onError = vi.fn();

    const result = await askStudioTwice(ask, parse, onError);

    expect(result).toEqual({ reply: null, why: "The Mac Studio is not set up." });
    expect(ask).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith("The Mac Studio is not set up.", "Studio is not set up");
  });
});
