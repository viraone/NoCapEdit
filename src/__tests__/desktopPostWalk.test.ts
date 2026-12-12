import { describe, it, expect } from "vitest";
import { walkPost, discardPost, safeTap } from "../../desktop/lib/postWalk.mjs";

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

function node(y: number, id: string, text = "", desc = "", checked?: boolean): N {
  return { text, desc, id, cls: "", clickable: false, x: 500, y, w: 100, h: 50, checked };
}

function makePhone(screens: Record<string, Screen>, start: string) {
  let current = start;
  const tapped: N[] = [];
  let isCancelled = false;
  return {
    tapped,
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
  };
}

const opts = { caption: "Hi\n\nThere", location: "", music: null };

describe("walkPost", () => {
  it("ready true when cross-posting is off", async () => {
    const phone = makePhone({
      editor: { nodes: [node(2280, "media_thumbnail_tray_button")], goes: { 2280: "post" } },
      post: {
        nodes: [
          node(215, "action_bar_textview_title", "New post"),
          node(600, "caption_input_text_view", "Hi\n\nThere"),
          node(1900, "", "Also share on…"),
          node(1900, "inline_subtitle", "Off"),
          node(2300, "share_footer_button", "", "Share"),
        ],
      },
    }, "editor");
    const r = await walkPost(phone, opts);
    expect(r.ready).toBe(true);
    expect(r.why).toBe("");
    expect(phone.tapped.some((n) => n.id === "share_footer_button")).toBe(false);
  });

  it("cancelled from start", async () => {
    const phone = makePhone({
      editor: { nodes: [node(2280, "media_thumbnail_tray_button")], goes: { 2280: "post" } },
      post: { nodes: [] },
    }, "editor");
    phone.cancel();
    const r = await walkPost(phone, opts);
    expect(r.ready).toBe(false);
    expect(r.why).toBe("Stopped before Share was tapped. Nothing was posted.");
    expect(phone.tapped).toHaveLength(0);
  });

  it("row moved under Share is not tapped", async () => {
    const phone = makePhone({
      editor: { nodes: [node(2280, "media_thumbnail_tray_button")], goes: { 2280: "post" } },
      post: {
        nodes: [
          node(215, "action_bar_textview_title", "New post"),
          node(600, "caption_input_text_view", "Hi\n\nThere"),
          node(2250, "", "Also share on…"),
          node(2250, "inline_subtitle", "2 profiles"),
          node(2300, "share_footer_button", "", "Share"),
        ],
      },
    }, "editor");
    const r = await walkPost(phone, opts);
    expect(r.ready).toBe(false);
    expect(phone.tapped.some((n) => n.y === 2250)).toBe(false);
  });

  it("switch on leads to share screen", async () => {
    const phone = makePhone({
      editor: { nodes: [node(2280, "media_thumbnail_tray_button")], goes: { 2280: "post" } },
      post: {
        nodes: [
          node(215, "action_bar_textview_title", "New post"),
          node(600, "caption_input_text_view", "Hi\n\nThere"),
          node(1900, "", "Also share on…"),
          node(1900, "inline_subtitle", "2 profiles"),
          node(2300, "share_footer_button", "", "Share"),
        ],
        goes: { 1900: "share" },
      },
      share: { nodes: [node(300, "share_switch")], back: "post" },
    }, "editor");
    const r = await walkPost(phone, opts);
    expect(r.ready).toBe(false);
    expect(r.why.endsWith("Nothing was shared.")).toBe(true);
  });
});

describe("discardPost", () => {
  it("taps Start over", async () => {
    const phone = makePhone({
      s: { nodes: [node(1000, "igds_alert_dialog_headline", "Start over?"), node(1285, "igds_alert_dialog_primary_button", "Start over")] },
    }, "s");
    const r = await discardPost(phone);
    expect(r).toBe(true);
    expect(phone.tapped.filter((n) => n.y === 1285)).toHaveLength(1);
  });

  it("does not tap Stop sharing", async () => {
    const phone = makePhone({
      s: { nodes: [node(1000, "igds_alert_dialog_headline", "Stop sharing to Facebook?"), node(1285, "igds_alert_dialog_primary_button", "Start over")], back: "s" },
    }, "s");
    const r = await discardPost(phone);
    expect(r).toBe(false);
    expect(phone.tapped).toHaveLength(0);
  });

  it("handles chain of 6 screens", async () => {
    const screens: Record<string, Screen> = {};
    for (let i = 0; i < 6; i++) {
      const name = `s${i}`;
      if (i < 5) {
        screens[name] = { nodes: [], back: `s${i + 1}` };
      } else {
        screens[name] = {
          nodes: [
            node(1000, "igds_alert_dialog_headline", "Start over?"),
            node(1285, "igds_alert_dialog_primary_button", "Start over")
          ]
        };
      }
    }
    const phone = makePhone(screens, "s0");
    const r = await discardPost(phone);
    expect(r).toBe(true);
  });
});

describe("safeTap", () => {
  it("taps audio bar under share if present", async () => {
    const phone = makePhone({
      s: {
        nodes: [
          node(2248, "audio_bar_select_tap_target"),
          node(2303, "share_footer_button", "", "Share")
        ]
      }
    }, "s");
    const audioNode = node(2248, "audio_bar_select_tap_target");
    await safeTap(phone, audioNode);
    expect(phone.tapped.some((n) => n.id === "audio_bar_select_tap_target")).toBe(true);
  });

  it("rejects other node under share", async () => {
    const phone = makePhone({
      s: {
        nodes: [
          node(2250, "other"),
          node(2303, "share_footer_button", "", "Share")
        ]
      }
    }, "s");
    const otherNode = node(2250, "other");
    await expect(safeTap(phone, otherNode)).rejects.toThrow("That row is under the Share button.");
    expect(phone.tapped).toHaveLength(0);
  });
});

describe("walkPost unavailable subtitle", () => {
  it("ready when subtitle reads 1 unavailable after all switches off", async () => {
    const phone = makePhone({
      editor: { nodes: [node(2280, "media_thumbnail_tray_button")], goes: { 2280: "post" } },
      post: {
        nodes: [
          node(215, "action_bar_textview_title", "New post"),
          node(600, "caption_input_text_view", "Hi\n\nThere"),
          node(1900, "", "Also share on…"),
          node(1900, "inline_subtitle", "1 unavailable"),
          node(2300, "share_footer_button", "", "Share"),
        ],
        goes: { 1900: "share" },
      },
      share: {
        nodes: [
          node(300, "share_switch", "", "", false),
          node(400, "share_switch", "", "", false),
        ],
        back: "post",
      },
    }, "editor");
    const r = await walkPost(phone, opts);
    expect(r.ready).toBe(true);
    expect(r.why).toBe("");
  });

  it("not ready when one switch stays checked despite 1 unavailable subtitle", async () => {
    const phone = makePhone({
      editor: { nodes: [node(2280, "media_thumbnail_tray_button")], goes: { 2280: "post" } },
      post: {
        nodes: [
          node(215, "action_bar_textview_title", "New post"),
          node(600, "caption_input_text_view", "Hi\n\nThere"),
          node(1900, "", "Also share on…"),
          node(1900, "inline_subtitle", "1 unavailable"),
          node(2300, "share_footer_button", "", "Share"),
        ],
        goes: { 1900: "share" },
      },
      share: {
        nodes: [
          node(300, "share_switch", "", "", false),
          node(400, "share_switch", "", "", true),
        ],
        back: "post",
      },
    }, "editor");
    const r = await walkPost(phone, opts);
    expect(r.ready).toBe(false);
    expect(r.why).toContain("cross-posting switch was still on");
  });

  it("not ready when subtitle reads Facebook at final check", async () => {
    const phone = makePhone({
      editor: { nodes: [node(2280, "media_thumbnail_tray_button")], goes: { 2280: "post" } },
      post: {
        nodes: [
          node(215, "action_bar_textview_title", "New post"),
          node(600, "caption_input_text_view", "Hi\n\nThere"),
          node(1900, "", "Also share on…"),
          node(1900, "inline_subtitle", "1 unavailable"),
          node(2300, "share_footer_button", "", "Share"),
        ],
        goes: { 1900: "share" },
      },
      share: {
        nodes: [
          node(300, "share_switch", "", "", false),
          node(400, "share_switch", "", "", false),
        ],
        back: "post2",
      },
      post2: {
        nodes: [
          node(215, "action_bar_textview_title", "New post"),
          node(600, "caption_input_text_view", "Hi\n\nThere"),
          node(1900, "", "Also share on…"),
          node(1900, "inline_subtitle", "Facebook"),
          node(2300, "share_footer_button", "", "Share"),
        ],
      },
    }, "editor");
    const r = await walkPost(phone, opts);
    expect(r.ready).toBe(false);
  });
});

describe("walkPost location", () => {
  it("ready with note containing both names", async () => {
    const phone = makePhone({
      editor: { nodes: [node(2280, "media_thumbnail_tray_button")], goes: { 2280: "post" } },
      post: {
        nodes: [
          node(215, "action_bar_textview_title", "New post"),
          node(600, "caption_input_text_view", "Hi\n\nThere"),
          node(1000, "", "Add location"),
          node(1900, "", "Also share on…"),
          node(1900, "inline_subtitle", "Off"),
          node(2300, "share_footer_button", "", "Share"),
        ],
        goes: { 1000: "loc" },
      },
      loc: {
        nodes: [
          node(300, "row_search_edit_text", "Rickshaw Restaurant"),
          node(500, "row_venue_title", "Rickshaw Restaurant and Lounge"),
        ],
        goes: { 500: "post2" },
      },
      post2: {
        nodes: [
          node(215, "action_bar_textview_title", "New post"),
          node(600, "caption_input_text_view", "Hi\n\nThere"),
          node(800, "", "Rickshaw Restaurant and Lounge", "Remove location"),
          node(1900, "", "Also share on…"),
          node(1900, "inline_subtitle", "Off"),
          node(2300, "share_footer_button", "", "Share"),
        ],
      },
    }, "editor");
    const r = await walkPost(phone, { caption: "Hi\n\nThere", location: "Rickshaw Restaurant", music: null });
    expect(r.ready).toBe(true);
    expect(r.notes.some((n) => n.includes("Rickshaw Restaurant") && n.includes("Rickshaw Restaurant and Lounge"))).toBe(true);
  });

  it("two longer rows -> not ready, nothing tapped on venue row", async () => {
    const phone = makePhone({
      editor: { nodes: [node(2280, "media_thumbnail_tray_button")], goes: { 2280: "post" } },
      post: {
        nodes: [
          node(215, "action_bar_textview_title", "New post"),
          node(600, "caption_input_text_view", "Hi\n\nThere"),
          node(1000, "", "Add location"),
          node(1900, "", "Also share on…"),
          node(1900, "inline_subtitle", "Off"),
          node(2300, "share_footer_button", "", "Share"),
        ],
        goes: { 1000: "loc" },
      },
      loc: {
        nodes: [
          node(300, "row_search_edit_text", "Rickshaw Restaurant"),
          node(500, "row_venue_title", "Rickshaw Restaurant and Lounge"),
          node(600, "row_venue_title", "Rickshaw Restaurant Bar"),
        ],
      },
    }, "editor");
    const r = await walkPost(phone, { caption: "Hi\n\nThere", location: "Rickshaw Restaurant", music: null });
    expect(r.ready).toBe(false);
    expect(phone.tapped.some((n) => n.id === "row_venue_title")).toBe(false);
  });
});
