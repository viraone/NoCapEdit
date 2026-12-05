import { describe, expect, it, vi } from "vitest";

const tagPeopleMock = vi.hoisted(() => vi.fn());

vi.mock("../../desktop/lib/postWalk.mjs", () => ({
  walkPost: async (_phone: unknown, options: { afterLocation?: () => Promise<unknown> }) => {
    if (options.afterLocation) await options.afterLocation();
    return { ready: true, why: "", notes: [] };
  },
  findRow: async (
    phone: { look: () => Promise<{ id: string; text: string }[]> },
    match: (n: { id: string; text: string }) => boolean,
  ) => {
    const nodes = await phone.look();
    const hit = nodes.find(match);
    return hit ? { hit, nodes } : null;
  },
  need: vi.fn(),
  safeTap: vi.fn(),
}));

vi.mock("../../desktop/lib/postTags.mjs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../desktop/lib/postTags.mjs")>();
  return { ...actual, tagPeople: tagPeopleMock };
});

import { preparePost, sharePrepared } from "../../desktop/lib/windowPost.mjs";

function makePhone(meta: string | null) {
  const nodes = [
    { id: "action_bar_textview_title", text: "New post", desc: "", x: 1, y: 1 },
    { id: "share_footer_button", text: "", desc: "", x: 1, y: 1 },
    { id: "caption_input_text_view", text: "Hi", desc: "", x: 1, y: 1 },
    { id: "tag_people_string", text: "", desc: "", x: 1, y: 1 },
    ...(meta !== null ? [{ id: "metadata_textview_people", text: meta, desc: "", x: 1, y: 1 }] : []),
  ];
  return {
    look: async () => nodes,
    scroll: async () => {},
    wait: async () => {},
    cancelled: () => false,
    step: () => {},
    open: async () => {},
    share: vi.fn(async () => ({ shared: true })),
  };
}

const wanted = (people: string[]) => ({ caption: "Hi", location: "", people });

describe("preparePost tags", () => {
  it("tags everyone asked for", async () => {
    tagPeopleMock.mockResolvedValue({ tagged: ["anna", "bob"], missed: [], extra: [] });
    const phone = makePhone(null);
    const r = await preparePost(phone as never, wanted(["anna", "bob"]));
    expect(r.ready).toBe(true);
    expect(r.problems).toEqual([]);
    expect(r.notes).toContain("Tagged: @anna @bob");
    expect(phone.share).not.toHaveBeenCalled();
  });

  it("reports a missed tag", async () => {
    tagPeopleMock.mockResolvedValue({ tagged: ["anna"], missed: ["nobody"], extra: [] });
    const r = await preparePost(makePhone(null) as never, wanted(["anna", "nobody"]));
    expect(r.problems).toEqual(["Not tagged: @nobody."]);
  });

  it("reports nothing tagged", async () => {
    tagPeopleMock.mockResolvedValue({ tagged: [], missed: [], extra: [] });
    const r = await preparePost(makePhone(null) as never, wanted(["anna"]));
    expect(r.problems).toEqual(["Not tagged: @anna."]);
  });

  it("reports an extra tag", async () => {
    tagPeopleMock.mockResolvedValue({ tagged: ["anna"], missed: [], extra: ["zed"] });
    const r = await preparePost(makePhone(null) as never, wanted(["anna"]));
    expect(r.problems).toHaveLength(1);
    expect(r.problems[0]).toContain("without being asked: @zed");
  });

  it("does not call tagPeople when no people asked", async () => {
    tagPeopleMock.mockClear();
    await preparePost(makePhone(null) as never, wanted([]));
    expect(tagPeopleMock).not.toHaveBeenCalled();
  });
});

describe("sharePrepared", () => {
  it("shares when tags match", async () => {
    const phone = makePhone("anna");
    const r = await sharePrepared(phone as never, wanted(["anna"]));
    expect(r.shared).toBe(true);
    expect(phone.share).toHaveBeenCalledTimes(1);
  });

  it("does not share when meta mismatches", async () => {
    const phone = makePhone("2 people");
    const r = await sharePrepared(phone as never, wanted(["anna"]));
    expect(r.shared).toBe(false);
    expect(phone.share).not.toHaveBeenCalled();
  });

  it("does not share when no people asked but meta present", async () => {
    const phone = makePhone("anna");
    const r = await sharePrepared(phone as never, wanted([]));
    expect(r.shared).toBe(false);
  });

  it("shares when two people match meta", async () => {
    const phone = makePhone("2 people");
    const r = await sharePrepared(phone as never, wanted(["anna", "bob"]));
    expect(r.shared).toBe(true);
  });
});
