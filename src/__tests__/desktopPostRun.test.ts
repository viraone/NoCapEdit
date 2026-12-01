import { describe, it, expect, vi, beforeEach } from "vitest";

const walkPost = vi.fn();
const discardPost = vi.fn();

vi.mock("../../desktop/lib/postWalk.mjs", () => ({
  walkPost: (...args: unknown[]) => walkPost(...args),
  discardPost: (...args: unknown[]) => discardPost(...args),
}));

import { runPost } from "../../desktop/lib/postRun.mjs";

type FakePhone = {
  waitFor: ReturnType<typeof vi.fn>;
  share: ReturnType<typeof vi.fn>;
  look: ReturnType<typeof vi.fn>;
  cancelled: ReturnType<typeof vi.fn>;
};

function makePhone(): FakePhone {
  return {
    waitFor: vi.fn().mockResolvedValue({ hit: { x: 1, y: 2 }, nodes: [] }),
    share: vi.fn().mockResolvedValue({ shared: true }),
    look: vi.fn().mockResolvedValue([]),
    cancelled: vi.fn().mockReturnValue(false),
  };
}

function makeHooks(order: string[]) {
  return {
    step: vi.fn(),
    beforeShare: vi.fn(() => {
      order.push("beforeShare");
      return true;
    }),
  };
}

const readyWalk = { ready: true, why: "", notes: [] };
const notReadyWalk = { ready: false, why: "nope", notes: [] };

beforeEach(() => {
  walkPost.mockReset();
  discardPost.mockReset();
});

describe("runPost", () => {
  it("ready walk: beforeShare is called before share, result.shared true", async () => {
    const phone = makePhone();
    const order: string[] = [];
    phone.share = vi.fn(async () => {
      order.push("share");
      return { shared: true };
    });
    const hooks = makeHooks(order);
    walkPost.mockResolvedValue(readyWalk);

    const res = await runPost(phone as never, { options: {} }, hooks as never);

    expect(order).toEqual(["beforeShare", "share"]);
    expect(res.shared).toBe(true);
  });

  it("walk not ready: share and beforeShare never called, tapped false", async () => {
    const phone = makePhone();
    const hooks = makeHooks([]);
    walkPost.mockResolvedValue(notReadyWalk);

    const res = await runPost(phone as never, { options: {} }, hooks as never);

    expect(phone.share).not.toHaveBeenCalled();
    expect(hooks.beforeShare).not.toHaveBeenCalled();
    expect(res.tapped).toBe(false);
  });

  it("beforeShare returns false: share never called", async () => {
    const phone = makePhone();
    const hooks = makeHooks([]);
    hooks.beforeShare = vi.fn(() => false);
    walkPost.mockResolvedValue(readyWalk);

    const res = await runPost(phone as never, { options: {} }, hooks as never);

    expect(phone.share).not.toHaveBeenCalled();
    expect(res.shared).toBe(false);
  });

  it("rehearse true with a ready walk: share and beforeShare never called, discardPost called, why ''", async () => {
    const phone = makePhone();
    const hooks = makeHooks([]);
    walkPost.mockResolvedValue(readyWalk);
    discardPost.mockResolvedValue(true);

    const res = await runPost(phone as never, { options: {}, rehearse: true }, hooks as never);

    expect(phone.share).not.toHaveBeenCalled();
    expect(hooks.beforeShare).not.toHaveBeenCalled();
    expect(discardPost).toHaveBeenCalled();
    expect(res.why).toBe("");
  });

  it("cancelled true after a ready walk: share never called", async () => {
    const phone = makePhone();
    const hooks = makeHooks([]);
    walkPost.mockResolvedValue(readyWalk);
    phone.cancelled = vi.fn().mockReturnValue(true);

    const res = await runPost(phone as never, { options: {} }, hooks as never);

    expect(phone.share).not.toHaveBeenCalled();
    expect(res.shared).toBe(false);
  });

  it("share throws: no tapped property on the result", async () => {
    const phone = makePhone();
    const hooks = makeHooks([]);
    walkPost.mockResolvedValue(readyWalk);
    phone.share = vi.fn().mockRejectedValue(new Error("boom"));

    const res = await runPost(phone as never, { options: {} }, hooks as never);

    expect("tapped" in res).toBe(false);
    expect(res.shared).toBe(false);
  });

  it("look() shows igds_alert_dialog_headline after share: shared false, tapped true", async () => {
    const phone = makePhone();
    const hooks = makeHooks([]);
    walkPost.mockResolvedValue(readyWalk);
    phone.look = vi.fn().mockResolvedValue([{ id: "igds_alert_dialog_headline" }]);

    const res = await runPost(phone as never, { options: {} }, hooks as never);

    expect(res.shared).toBe(false);
    expect(res.tapped).toBe(true);
  });

  it("song with title but empty artist: walkPost not called", async () => {
    const phone = makePhone();
    const hooks = makeHooks([]);

    const res = await runPost(
      phone as never,
      { options: { music: { title: "Song", artist: "   " } } },
      hooks as never
    );

    expect(walkPost).not.toHaveBeenCalled();
    expect(res.shared).toBe(false);
  });
});
