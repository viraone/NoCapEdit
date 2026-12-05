import { describe, expect, it } from "vitest";
import { clearingKeys, guardedSteps } from "../../desktop/lib/guardedType.mjs";

function play(line: string): string {
  let buf = "";
  let cursor = 0;
  const steps = guardedSteps(line);
  for (const step of steps) {
    if ("text" in step) {
      for (const ch of step.text) {
        const before = buf.slice(0, cursor);
        const shouldCap = before.length === 0 || /^\s+$/.test(before) || /[.!?]\s+$/.test(before);
        const insert = shouldCap && ch >= "a" && ch <= "z" ? ch.toUpperCase() : ch;
        buf = buf.slice(0, cursor) + insert + buf.slice(cursor);
        cursor += 1;
      }
    } else {
      for (const key of step.keys) {
        if (key === 21) {
          if (cursor > 0) cursor -= 1;
        } else if (key === 22) {
          if (cursor < buf.length) cursor += 1;
        } else if (key === 67) {
          if (cursor > 0) {
            buf = buf.slice(0, cursor - 1) + buf.slice(cursor);
            cursor -= 1;
          }
        }
      }
    }
  }
  return buf;
}

describe("play", () => {
  const lines = [
    "https://stagetimepnw.tapandlaunch.com",
    "Sign up is open now!",
    "open mic moves. see you there! https://x.com",
    "  indented link",
    "a",
    "",
    "Done. 5 pm? ok",
  ];
  for (const line of lines) {
    it(`returns ${JSON.stringify(line)}`, () => {
      expect(play(line)).toBe(line);
    });
  }
});

describe("guardedSteps", () => {
  it("Hello there", () => {
    expect(guardedSteps("Hello there")).toEqual([{ text: "Hello there" }]);
  });
  it("hi", () => {
    expect(guardedSteps("hi")).toEqual([{ text: "xhi" }, { keys: [21, 21, 67, 22, 22] }]);
  });
  it("see https://x.com now", () => {
    expect(guardedSteps("see https://x.com now")).toEqual([{ text: "xsee" }, { keys: [21, 21, 21, 67, 22, 22, 22] }, { text: " https://x.com now" }]);
  });
  it("empty", () => {
    expect(guardedSteps("")).toEqual([]);
  });
});

describe("clearingKeys", () => {
  it("10", () => {
    expect(clearingKeys(10)).toEqual([Array(14).fill(67), Array(14).fill(112)]);
  });
  it("500", () => {
    const rounds = clearingKeys(500);
    for (const r of rounds) expect(r.length).toBeLessThanOrEqual(200);
    const all = rounds.flat();
    expect(all.filter((k) => k === 67).length).toBe(504);
    expect(all.filter((k) => k === 112).length).toBe(504);
    const first112 = rounds.findIndex((r) => r.includes(112));
    const last67 = rounds.map((r) => r.includes(67)).lastIndexOf(true);
    expect(last67).toBeLessThan(first112);
  });
});
