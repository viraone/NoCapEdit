import { describe, it, expect, vi } from "vitest";
import { walkTikTok } from "../../desktop/lib/tiktokWalk.mjs";
import type { UiNode } from "../../desktop/lib/phone.mjs";

function makeNode(overrides: Partial<UiNode> & { text: string; cls: string }): UiNode {
  return {
    text: overrides.text,
    desc: overrides.desc ?? "",
    id: overrides.id ?? "",
    cls: overrides.cls,
    clickable: overrides.clickable ?? false,
    x: overrides.x ?? 0,
    y: overrides.y ?? 0,
    w: overrides.w ?? 100,
    h: overrides.h ?? 50,
    ...(overrides.checked !== undefined ? { checked: overrides.checked } : {}),
  };
}

function editScreen(): UiNode[] {
  return [
    makeNode({ text: "Next", cls: "TextView" }),
    makeNode({ text: "Your Story", cls: "TextView" }),
  ];
}

function postScreen(captionText = "Add description..."): UiNode[] {
  return [
    makeNode({ text: captionText, cls: "EditText" }),
    makeNode({ text: "Post", cls: "Button" }),
    makeNode({ text: "Drafts", cls: "Button" }),
  ];
}

function makeFakePhone(opts: {
  edit?: UiNode[];
  post?: UiNode[];
  typeImpl?: (t: string, screen: UiNode[]) => void;
  cancelled?: () => boolean;
}) {
  let screen: UiNode[] = opts.edit ?? editScreen();
  const tapped: UiNode[] = [];
  const typed: string[] = [];

  const phone = {
    look: vi.fn(async () => screen),
    tap: vi.fn(async (n: UiNode) => {
      tapped.push(n);
      if (n.text === "Next") {
        screen = opts.post ?? postScreen();
      }
    }),
    type: vi.fn(async (t: string) => {
      typed.push(t);
      if (opts.typeImpl) {
        opts.typeImpl(t, screen);
      } else {
        const box = screen.find((n) => n.cls === "EditText");
        if (box) box.text = t;
      }
    }),
    space: vi.fn(async () => {}),
    wait: vi.fn(async () => {}),
    cancelled: opts.cancelled ?? (() => false),
  };

  return { phone, tapped, typed, getScreen: () => screen };
}

describe("walkTikTok", () => {
  it("case 1: caption with newlines and hashtags — returns [], box holds it, taps are Next then box, no Post tap", async () => {
    const caption = "My cat box\n\n#cats #litterbox";
    const { phone, tapped, getScreen } = makeFakePhone({});

    const problems = await walkTikTok(phone, caption);

    expect(problems).toEqual([]);
    const box = getScreen().find((n) => n.cls === "EditText");
    expect(box).toBeDefined();
    expect(box!.text).toBe(caption);
    expect(tapped.length).toBe(2);
    expect(tapped[0].text).toBe("Next");
    expect(tapped[1].cls).toBe("EditText");
    expect(tapped.some((n) => n.text === "Post")).toBe(false);
  });

  it("case 2: already on the post screen — no Next tap, types", async () => {
    const caption = "hello world";
    const { phone, tapped, typed } = makeFakePhone({
      edit: postScreen(),
    });

    const problems = await walkTikTok(phone, caption);

    expect(problems).toEqual([]);
    expect(tapped.length).toBe(1);
    expect(tapped[0].cls).toBe("EditText");
    expect(typed.length).toBe(1);
    expect(typed[0]).toBe("hello world");
  });

  it("case 3: box already holds 'old words' — nothing typed, one problem", async () => {
    const caption = "new caption";
    const { phone, typed } = makeFakePhone({
      edit: postScreen("old words"),
    });

    const problems = await walkTikTok(phone, caption);

    expect(problems.length).toBe(1);
    expect(problems[0]).toContain("already had words");
    expect(typed.length).toBe(0);
  });

  it("case 4: no Next and no box — one problem, no taps", async () => {
    const caption = "some caption";
    const emptyScreen: UiNode[] = [];
    const { phone, tapped, typed } = makeFakePhone({
      edit: emptyScreen,
    });

    const problems = await walkTikTok(phone, caption);

    expect(problems.length).toBe(1);
    expect(problems[0]).toContain("Next button did not show");
    expect(tapped.length).toBe(0);
    expect(typed.length).toBe(0);
  });

  it("case 5: read-back differs (type stores only half) — a problem", async () => {
    const caption = "full caption here";
    const { phone } = makeFakePhone({
      edit: postScreen(),
      typeImpl: (t: string, screen: UiNode[]) => {
        const box = screen.find((n) => n.cls === "EditText");
        if (box) box.text = t.slice(0, Math.floor(t.length / 2));
      },
    });

    const problems = await walkTikTok(phone, caption);

    expect(problems.length).toBe(1);
    expect(problems[0]).toContain("not exactly yours");
  });

  it("case 6: caption with emoji — types without the emoji and returns a problem naming it", async () => {
    const caption = "hi 😺 there";
    const { phone, typed } = makeFakePhone({
      edit: postScreen(),
    });

    const problems = await walkTikTok(phone, caption);

    expect(problems.length).toBe(1);
    expect(problems[0]).toContain("😺");
    expect(typed.length).toBe(1);
    expect(typed[0]).not.toContain("😺");
  });

  it("case 7: cancelled() true from the start — nothing tapped or typed", async () => {
    const caption = "anything";
    const { phone, tapped, typed } = makeFakePhone({
      cancelled: () => true,
    });

    await walkTikTok(phone, caption);

    expect(tapped.length).toBe(0);
    expect(typed.length).toBe(0);
  });

  it("case 8: empty caption on Edit screen — taps only Next, lands on Post screen, returns []", async () => {
    const caption = "";
    const { phone, tapped, typed, getScreen } = makeFakePhone({});

    const problems = await walkTikTok(phone, caption);

    expect(problems).toEqual([]);
    expect(tapped.length).toBe(1);
    expect(tapped[0].text).toBe("Next");
    expect(tapped.some((n) => n.text === "Post")).toBe(false);
    expect(tapped.some((n) => n.text === "Drafts")).toBe(false);
    expect(tapped.some((n) => n.cls === "EditText")).toBe(false);
    expect(typed.length).toBe(0);
    const box = getScreen().find((n) => n.cls === "EditText");
    expect(box).toBeDefined();
  });

  it("case 9: empty caption already on Post screen — 0 taps, 0 types, returns []", async () => {
    const caption = "";
    const { phone, tapped, typed } = makeFakePhone({
      edit: postScreen(),
    });

    const problems = await walkTikTok(phone, caption);

    expect(problems).toEqual([]);
    expect(tapped.length).toBe(0);
    expect(typed.length).toBe(0);
  });
});
