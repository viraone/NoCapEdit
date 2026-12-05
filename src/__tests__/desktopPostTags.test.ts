import { describe, expect, it } from "vitest";
import { splitTags, tagSpot, tagSummary, taggedOn, tagPeople } from "../../desktop/lib/postTags.mjs";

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
}

interface PhoneOpts {
  results?: Record<string, string[]>;
  cancelled?: boolean;
  metaText?: string;
}

function makePhone(picked: string[], opts: PhoneOpts = {}) {
  let screen: "post" | "tags" | "search" = "post";
  const calls: string[] = [];
  const results = opts.results ?? {};
  const typed: Record<string, string> = {};
  const rec = (name: string) => calls.push(name);

  const postNodes = (): N[] => {
    const nodes: N[] = [
      { text: "", desc: "", id: "tag_people_string", cls: "", clickable: true, x: 100, y: 200, w: 300, h: 50 },
      { text: "", desc: "Share", id: "share_footer_button", cls: "", clickable: true, x: 100, y: 1900, w: 300, h: 50 },
    ];
    if (picked.length > 0) {
      const text = opts.metaText ?? (picked.length === 1 ? picked[0] : `${picked.length} people`);
      nodes.push({ text, desc: "", id: "metadata_textview_people", cls: "", clickable: false, x: 100, y: 260, w: 300, h: 40 });
    }
    return nodes;
  };

  const tagsNodes = (): N[] => {
    const nodes: N[] = [
      { text: "", desc: "", id: "tag_image_view", cls: "", clickable: true, x: 540, y: 829, w: 1080, h: 1080 },
      { text: "", desc: "Done", id: "", cls: "", clickable: true, x: 100, y: 100, w: 100, h: 50 },
    ];
    for (const name of picked) {
      nodes.push({ text: "", desc: `Tagged user ${name}`, id: "", cls: "", clickable: false, x: 100, y: 300, w: 100, h: 50 });
    }
    return nodes;
  };

  const searchNodes = (): N[] => {
    const nodes: N[] = [
      { text: "", desc: "", id: "search_edit_text", cls: "", clickable: true, x: 100, y: 100, w: 400, h: 50 },
    ];
    const key = typed["search_edit_text"] ?? "";
    for (const u of results[key] ?? []) {
      nodes.push({ text: u, desc: "", id: "row_search_user_username", cls: "", clickable: true, x: 100, y: 200, w: 400, h: 50 });
    }
    return nodes;
  };

  const look = async (): Promise<N[]> => {
    rec("look");
    return screen === "post" ? postNodes() : screen === "tags" ? tagsNodes() : searchNodes();
  };

  return {
    calls,
    get screen() { return screen; },
    open: async () => { rec("open"); },
    look,
    type: async () => { rec("type"); },
    scroll: async () => { rec("scroll"); },
    wait: async () => { rec("wait"); },
    step: () => { rec("step"); },
    cancelled: () => opts.cancelled ?? false,
    waitFor: async (want: { id?: string; text?: string; desc?: string }) => {
      rec("waitFor");
      const nodes = await look();
      const hit = nodes.find((n) => {
        if (want.id !== undefined && n.id !== want.id) return false;
        if (want.text !== undefined && n.text !== want.text) return false;
        if (want.desc !== undefined && n.desc !== want.desc) return false;
        return true;
      });
      return hit ? { hit, nodes } : null;
    },
    typeChecked: async (id: string, text: string) => {
      rec("typeChecked");
      typed[id] = text;
      return true;
    },
    tap: async (n: { x: number; y: number }) => {
      rec("tap");
      const nodes = await look();
      let full = nodes.find((x) => x.x === n.x && x.y === n.y);
      
      if (!full) {
        full = nodes.find((x) => {
          if (!x.clickable) return false;
          const left = x.x - x.w / 2;
          const top = x.y - x.h / 2;
          const right = x.x + x.w / 2;
          const bottom = x.y + x.h / 2;
          return n.x >= left && n.x <= right && n.y >= top && n.y <= bottom;
        });
      }

      if (!full) return;
      if (full.id === "tag_people_string") screen = "tags";
      else if (full.id === "tag_image_view") screen = "search";
      else if (full.id === "row_search_user_username") { picked.push(full.text); screen = "tags"; }
      else if (full.desc === "Done") screen = "post";
    },
    back: async () => {
      rec("back");
      if (screen === "search") screen = "tags";
    },
  };
}

describe("splitTags", () => {
  it("splits valid and invalid", () => {
    expect(splitTags(["@A.b", "a.B", "two words", ""])).toEqual({ valid: ["A.b"], invalid: ["two words"] });
  });
});

describe("tagSpot", () => {
  const box = { x: 540, y: 829, w: 1080, h: 1080 };
  it("index 0", () => {
    expect(tagSpot(box, 0)).toEqual({ x: 270, y: 613 });
  });
  it("index 4", () => {
    expect(tagSpot(box, 4)).toEqual({ x: 540, y: 721 });
  });
});

describe("tagSummary", () => {
  it("empty", () => { expect(tagSummary([])).toBe(""); });
  it("one", () => { expect(tagSummary(["bob"])).toBe("bob"); });
  it("three", () => { expect(tagSummary(["a", "b", "c"])).toBe("3 people"); });
});

describe("taggedOn", () => {
  it("ignores non-name desc", () => {
    const nodes: N[] = [
      { text: "", desc: "Tagged user Who's this?", id: "", cls: "", clickable: false, x: 0, y: 0, w: 0, h: 0 },
    ];
    expect(taggedOn(nodes)).toEqual([]);
  });
});

describe("tagPeople", () => {
  it("tags anna and bob", async () => {
    const picked: string[] = [];
    const phone = makePhone(picked, { results: { anna: ["anna"], bob: ["bob"] } });
    const r = await tagPeople(phone, ["anna", "bob"]);
    expect(r.tagged).toEqual(["anna", "bob"]);
    expect(r.missed).toEqual([]);
    expect(r.extra).toEqual([]);
    expect(phone.screen).toBe("post");
  });

  it("misses anna when only anna.x exists", async () => {
    const picked: string[] = [];
    const phone = makePhone(picked, { results: { anna: ["anna.x"] } });
    const r = await tagPeople(phone, ["anna"]);
    expect(r.missed).toEqual(["anna"]);
    expect(r.tagged).toEqual([]);
    expect(picked).toEqual([]);
    expect(phone.screen).toBe("post");
  });

  it("invalid people call no phone methods", async () => {
    const picked: string[] = [];
    const phone = makePhone(picked);
    const r = await tagPeople(phone, ["two words"]);
    expect(r.missed).toEqual(["two words"]);
    expect(phone.calls).toEqual([]);
  });

  it("rejects when cancelled", async () => {
    const picked: string[] = [];
    const phone = makePhone(picked, { cancelled: true, results: { anna: ["anna"] } });
    await expect(tagPeople(phone, ["anna"])).rejects.toThrow();
  });

  it("rejects when metadata mismatches", async () => {
    const picked: string[] = [];
    const phone = makePhone(picked, { results: { anna: ["anna"] }, metaText: "someone else" });
    await expect(tagPeople(phone, ["anna"])).rejects.toThrow(/does not show the tags/);
  });
});
