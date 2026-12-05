import { describe, it, expect } from "vitest";
import { keepingShape } from "../../desktop/lib/windowPost.mjs";
import { runPost } from "../../desktop/lib/postRun.mjs";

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

const postNodes = (caption: string): N[] => [
  node(215, "action_bar_textview_title", "New post"),
  node(600, "caption_input_text_view", caption),
  node(1900, "", "Also share on…"),
  node(1900, "inline_subtitle", "Off"),
  node(2300, "share_footer_button", "", "Share"),
];

const job = { options: { caption: "Hi", location: "", music: null }, rehearse: false };
const hooks = { step: () => {}, beforeShare: () => true };

function buildPhone() {
  const editor: Screen = {
    nodes: [node(100, "", "", "Ratio"), node(2280, "media_thumbnail_tray_button")],
    goes: { 100: "sheet", 2280: "post" },
  };
  const sheet: Screen = {
    nodes: [node(300, "", "", "Landscape"), node(500, "bottom_sheet_done_button")],
    goes: { 500: "editor" },
  };
  const post: Screen = { nodes: postNodes("Hi") };
  return makePhone({ editor, sheet, post }, "editor");
}

describe("keepingShape via runPost", () => {
  it("Landscape", async () => {
    const phone = buildPhone();
    const result = await runPost(keepingShape(phone, "Landscape"), job, hooks);
    expect(result.shared).toBe(true);
    expect(phone.shareCalls).toHaveLength(1);
    expect(phone.tapped[0].desc).toBe("Ratio");
    expect(phone.tapped[1].desc).toBe("Landscape");
    expect(phone.tapped[2].id).toBe("bottom_sheet_done_button");
  });

  it("Portrait", async () => {
    const phone = buildPhone();
    const result = await runPost(keepingShape(phone, "Portrait"), job, hooks);
    expect(result.shared).toBe(false);
    expect(result.why).toContain("Portrait");
    expect(phone.shareCalls).toHaveLength(0);
  });

  it("empty choice", async () => {
    const phone = buildPhone();
    const result = await runPost(keepingShape(phone, ""), job, hooks);
    expect(result.shared).toBe(true);
    expect(phone.tapped.some((n) => n.desc === "Ratio")).toBe(false);
  });
});
