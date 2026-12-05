import { describe, it, expect } from "vitest";
import { windowPostWanted, preparePost, sharePrepared, shapeChoice } from "../../desktop/lib/windowPost.mjs";

interface N {
  text: string;
  desc: string;
  id: string;
  cls: string;
  clickable: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
  checked?: boolean;
}

interface Screen {
  nodes: N[];
  goes?: Record<number, string>;
  back?: string;
}

function node(y: number, id: string, text = "", desc = ""): N {
  return { text, desc, id, cls: "", clickable: false, x: 500, y, w: 100, h: 50 };
}

function makePhone(screens: Record<string, Screen>, start: string) {
  let current = start;
  const tapped: N[] = [];
  const shareCalls: { x: number; y: number }[] = [];
  let isCancelled = false;
  return {
    tapped,
    shareCalls,
    cancel() { isCancelled = true; },
    open: async () => { current = start; },
    look: async () => screens[current].nodes,
    waitFor: async (want: { id?: string; text?: string; desc?: string }) => {
      const nodes = screens[current].nodes;
      const hit = nodes.find((n) => {
        if (want.id !== undefined && n.id !== want.id) return false;
        if (want.text !== undefined && n.text !== want.text) return false;
        if (want.desc !== undefined && n.desc !== want.desc) return false;
        return true;
      });
      return hit ? { hit, nodes } : null;
    },
    tap: async (n: { x: number; y: number }) => {
      const full = screens[current].nodes.find((x) => x.x === n.x && x.y === n.y);
      if (full) tapped.push(full);
      const g = screens[current].goes?.[n.y];
      if (g) current = g;
    },
    back: async () => {
      const b = screens[current].back;
      if (b) current = b;
    },
    typeChecked: async () => true,
    type: async () => {},
    wait: async () => {},
    scroll: async () => {},
    step: () => {},
    cancelled: () => isCancelled,
    share: async (n: { x: number; y: number }) => {
      shareCalls.push(n);
      return { shared: true };
    },
  };
}

const postNodes = (caption: string, title = "New post", hasShare = true): N[] => [
  node(215, "action_bar_textview_title", title),
  node(600, "caption_input_text_view", caption),
  node(1900, "", "Also share on…"),
  node(1900, "inline_subtitle", "Off"),
  ...(hasShare ? [node(2300, "share_footer_button", "", "Share")] : []),
];

const editorScreen = { nodes: [node(2280, "media_thumbnail_tray_button")], goes: { 2280: "post" } };

describe("shapeChoice", () => {
  it("landscape", () => {
    expect(shapeChoice(960, 640)).toBe("Landscape");
  });
  it("portrait", () => {
    expect(shapeChoice(800, 1000)).toBe("Portrait");
  });
  it("square", () => {
    expect(shapeChoice(1000, 1000)).toBe("");
  });
  it("near square", () => {
    expect(shapeChoice(1000, 995)).toBe("");
  });
});

describe("windowPostWanted", () => {
  it("normalizes caption, location and people", () => {
    const r = windowPostWanted({ caption: " hi\r\nthere ", location: " The  Place ", people: ["@a", "bad!name"] });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).toEqual({ caption: "hi\nthere", location: "The Place", people: ["a", "bad!name"] });
  });

  it("rejects emoji in caption", () => {
    const r = windowPostWanted({ caption: "hi 😀", location: "", people: [] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.why.startsWith("The phone cannot type")).toBe(true);
  });

  it("rejects caption over 2200 chars", () => {
    const r = windowPostWanted({ caption: "a".repeat(2201), location: "", people: [] });
    expect(r.ok).toBe(false);
  });
});

describe("preparePost", () => {
  const base = { caption: "Hi", location: "", people: [] as string[] };

  it("no people -> ready, notes off, no share", async () => {
    const phone = makePhone({ editor: editorScreen, post: { nodes: postNodes("Hi") } }, "editor");
    const r = await preparePost(phone, base);
    expect(r.ready).toBe(true);
    expect(r.problems).toEqual([]);
    expect(r.notes.some((n) => n.includes("Facebook and Threads: off for this post."))).toBe(true);
    expect(phone.shareCalls).toHaveLength(0);
  });

  it("people -> ready with problem, no share", async () => {
    const phone = makePhone({ editor: editorScreen, post: { nodes: postNodes("Hi") } }, "editor");
    const r = await preparePost(phone, { ...base, people: ["a"] });
    expect(r.ready).toBe(true);
    expect(r.problems.some((p) => p.includes("@a"))).toBe(true);
    expect(phone.shareCalls).toHaveLength(0);
  });

  it("location without add row -> failed", async () => {
    const phone = makePhone({ editor: editorScreen, post: { nodes: postNodes("Hi") } }, "editor");
    const r = await preparePost(phone, { ...base, location: "Nowhere" });
    expect(r.ready).toBe(false);
    expect(r.stoppedAt).toBe("failed");
    expect(r.error?.includes("Facebook and Threads may still be on")).toBe(true);
    expect(phone.shareCalls).toHaveLength(0);
  });

  it("cancelled -> cancelled", async () => {
    const phone = makePhone({ editor: editorScreen, post: { nodes: postNodes("Hi") } }, "editor");
    phone.cancel();
    const r = await preparePost(phone, base);
    expect(r.ready).toBe(false);
    expect(r.stoppedAt).toBe("cancelled");
  });

  it("choice Landscape -> ready, taps Ratio then Landscape then Done", async () => {
    const ratioEditor: Screen = {
      nodes: [node(100, "", "", "Ratio"), node(2280, "media_thumbnail_tray_button")],
      goes: { 100: "sheet", 2280: "post" },
    };
    const sheetScreen: Screen = {
      nodes: [node(300, "", "", "Landscape"), node(500, "bottom_sheet_done_button")],
      goes: { 500: "editor2" },
    };
    const editor2Screen: Screen = {
      nodes: [node(2280, "media_thumbnail_tray_button")],
      goes: { 2280: "post" },
    };
    const phone = makePhone(
      { editor: ratioEditor, sheet: sheetScreen, editor2: editor2Screen, post: { nodes: postNodes("Hi") } },
      "editor",
    );
    const r = await preparePost(phone, base, "Landscape");
    expect(r.ready).toBe(true);
    expect(phone.tapped[0].desc).toBe("Ratio");
    expect(phone.tapped[1].desc).toBe("Landscape");
    expect(phone.tapped[2].id).toBe("bottom_sheet_done_button");
    expect(phone.shareCalls).toHaveLength(0);
  });

  it("choice Portrait with no Portrait on sheet -> failed", async () => {
    const ratioEditor: Screen = {
      nodes: [node(100, "", "", "Ratio"), node(2280, "media_thumbnail_tray_button")],
      goes: { 100: "sheet", 2280: "post" },
    };
    const sheetScreen: Screen = {
      nodes: [node(300, "", "", "Landscape"), node(500, "bottom_sheet_done_button")],
      goes: { 500: "editor2" },
    };
    const editor2Screen: Screen = {
      nodes: [node(2280, "media_thumbnail_tray_button")],
      goes: { 2280: "post" },
    };
    const phone = makePhone(
      { editor: ratioEditor, sheet: sheetScreen, editor2: editor2Screen, post: { nodes: postNodes("Hi") } },
      "editor",
    );
    const r = await preparePost(phone, base, "Portrait");
    expect(r.ready).toBe(false);
    expect(r.stoppedAt).toBe("failed");
    expect(r.error?.includes("Portrait")).toBe(true);
    expect(phone.shareCalls).toHaveLength(0);
  });

  it("no choice -> Ratio never tapped", async () => {
    const ratioEditor: Screen = {
      nodes: [node(100, "", "", "Ratio"), node(2280, "media_thumbnail_tray_button")],
      goes: { 100: "sheet", 2280: "post" },
    };
    const phone = makePhone(
      { editor: ratioEditor, post: { nodes: postNodes("Hi") } },
      "editor",
    );
    const r = await preparePost(phone, base);
    expect(r.ready).toBe(true);
    expect(phone.tapped.some((n) => n.desc === "Ratio")).toBe(false);
  });
});

describe("sharePrepared", () => {
  const wanted = { caption: "Hi", location: "", people: [] as string[] };

  it("matching caption -> shared", async () => {
    const phone = makePhone({ post: { nodes: postNodes("Hi") } }, "post");
    const r = await sharePrepared(phone, wanted);
    expect(r.shared).toBe(true);
    expect(phone.shareCalls).toHaveLength(1);
  });

  it("different caption -> not shared", async () => {
    const phone = makePhone({ post: { nodes: postNodes("Other") } }, "post");
    const r = await sharePrepared(phone, wanted);
    expect(r.shared).toBe(false);
    expect(phone.shareCalls).toHaveLength(0);
  });

  it("wrong title -> not shared", async () => {
    const phone = makePhone({ post: { nodes: postNodes("Hi", "Edit") } }, "post");
    const r = await sharePrepared(phone, wanted);
    expect(r.shared).toBe(false);
    expect(phone.shareCalls).toHaveLength(0);
  });

  it("no share button -> not shared", async () => {
    const phone = makePhone({ post: { nodes: postNodes("Hi", "New post", false) } }, "post");
    const r = await sharePrepared(phone, wanted);
    expect(r.shared).toBe(false);
    expect(phone.shareCalls).toHaveLength(0);
  });

  it("cancelled -> not shared", async () => {
    const phone = makePhone({ post: { nodes: postNodes("Hi") } }, "post");
    phone.cancel();
    const r = await sharePrepared(phone, wanted);
    expect(r.shared).toBe(false);
    expect(phone.shareCalls).toHaveLength(0);
  });
});
