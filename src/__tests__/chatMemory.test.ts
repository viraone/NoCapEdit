import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  MAX_SAVED_MESSAGES,
  MAX_SAVED_CHARS,
  MAX_SAVED_PROJECTS,
  packThread,
  unpackThread,
  saveThread,
  loadThread,
  forgetThread,
} from "@/lib/chat/chatMemory";
import type { ChatMessage } from "@/lib/chat/chatStore";

const INDEX_KEY = "reelflow.chatThread.index";
const KEY_PREFIX = "reelflow.chatThread.";

function makeStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => map.clear(),
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    get length() {
      return map.size;
    },
  };
}

let storage: ReturnType<typeof makeStorage>;

beforeEach(() => {
  storage = makeStorage();
  vi.stubGlobal("window", { localStorage: storage });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function msg(id: number, role: "you" | "ai", text: string, extra: Partial<ChatMessage> = {}): ChatMessage {
  return { id, role, text, ...extra };
}

describe("packThread / unpackThread", () => {
  it("round trip keeps proposal and hidden", () => {
    const messages: ChatMessage[] = [
      msg(1, "you", "hello"),
      msg(2, "ai", "hi", {
        by: "NoCap Edit",
        hidden: true,
        proposal: { changes: [], refused: [], basis: "b" },
      }),
    ];
    const packed = packThread(messages);
    const out = unpackThread(packed);
    expect(out).toEqual(messages);
    expect(out[1].proposal).toEqual({ changes: [], refused: [], basis: "b" });
    expect(out[1].hidden).toBe(true);
  });

  it("empty list gives empty string", () => {
    expect(packThread([])).toBe("");
  });

  it("100 messages are cut to the last 80", () => {
    const messages: ChatMessage[] = [];
    for (let i = 1; i <= 100; i++) {
      messages.push(msg(i, i % 2 === 0 ? "ai" : "you", "m" + i));
    }
    const out = unpackThread(packThread(messages));
    expect(out.length).toBe(MAX_SAVED_MESSAGES);
    expect(out[0].id).toBe(21);
    expect(out[out.length - 1].id).toBe(100);
  });

  it("a very long conversation is cut under 300,000 characters and keeps the newest message", () => {
    const big = "x".repeat(10_000);
    const messages: ChatMessage[] = [];
    for (let i = 1; i <= 60; i++) {
      messages.push(msg(i, i % 2 === 0 ? "ai" : "you", big + i));
    }
    const packed = packThread(messages);
    expect(packed.length).toBeLessThanOrEqual(MAX_SAVED_CHARS);
    const out = unpackThread(packed);
    expect(out.length).toBeGreaterThan(1);
    expect(out[out.length - 1].id).toBe(60);
  });

  it("unpack of bad JSON gives empty", () => {
    expect(unpackThread("{not json")).toEqual([]);
  });

  it("unpack of wrong v gives empty", () => {
    expect(unpackThread(JSON.stringify({ v: 2, messages: [msg(1, "you", "a")] }))).toEqual([]);
  });

  it("unpack drops items with a bad role or missing id", () => {
    const raw = JSON.stringify({
      v: 1,
      messages: [
        { id: 1, role: "you", text: "ok" },
        { id: 2, role: "bot", text: "bad role" },
        { role: "ai", text: "no id" },
        { id: 4, role: "ai", text: 5 },
      ],
    });
    const out = unpackThread(raw);
    expect(out).toEqual([{ id: 1, role: "you", text: "ok" }]);
  });
});

describe("saveThread / loadThread / forgetThread", () => {
  it("save then load", () => {
    const messages = [msg(1, "you", "a"), msg(2, "ai", "b")];
    saveThread("p1", messages);
    expect(loadThread("p1")).toEqual(messages);
  });

  it("saving [] removes the key and the index entry", () => {
    saveThread("p1", [msg(1, "you", "a")]);
    saveThread("p1", []);
    expect(storage.getItem(KEY_PREFIX + "p1")).toBeNull();
    const index = JSON.parse(storage.getItem(INDEX_KEY) ?? "[]");
    expect(index).not.toContain("p1");
  });

  it("41 projects saved leaves 40 and the first one's conversation gone", () => {
    for (let i = 1; i <= MAX_SAVED_PROJECTS + 1; i++) {
      saveThread("p" + i, [msg(i, "you", "m" + i)]);
    }
    const index = JSON.parse(storage.getItem(INDEX_KEY) ?? "[]");
    expect(index.length).toBe(MAX_SAVED_PROJECTS);
    expect(index).not.toContain("p1");
    expect(storage.getItem(KEY_PREFIX + "p1")).toBeNull();
    expect(loadThread("p2")).toEqual([msg(2, "you", "m2")]);
  });

  it("saving the same project twice keeps one index entry at the end", () => {
    saveThread("p1", [msg(1, "you", "a")]);
    saveThread("p2", [msg(2, "you", "b")]);
    saveThread("p1", [msg(3, "you", "c")]);
    const index = JSON.parse(storage.getItem(INDEX_KEY) ?? "[]");
    expect(index).toEqual(["p2", "p1"]);
  });

  it("a localStorage whose setItem throws does not throw", () => {
    storage.setItem = () => {
      throw new Error("boom");
    };
    expect(() => saveThread("p1", [msg(1, "you", "a")])).not.toThrow();
  });

  it("no window: loadThread gives empty and saveThread does not throw", () => {
    vi.unstubAllGlobals();
    expect(loadThread("p1")).toEqual([]);
    expect(() => saveThread("p1", [msg(1, "you", "a")])).not.toThrow();
    expect(() => forgetThread("p1")).not.toThrow();
  });
});
